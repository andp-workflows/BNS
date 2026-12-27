import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DispatchStatus,
  OrderStatus,
  OrderType,
  PackagingStatus,
  UserRole,
} from '@prisma/client';

import { BatchesService } from '../../batches/services/batches.service';
import { CreateOrderDto } from '../dto/create-order.dto';
import { ListOrdersDto } from '../dto/list-orders.dto';
import { canDispatch, withDerivedStatuses } from '../order-status';
import { OrderRepository } from '../repositories/order.repository';

@Injectable()
export class OrdersService {
  constructor(
    private readonly orderRepository: OrderRepository,
    private readonly batchesService: BatchesService,
  ) {}

  async createOrder(dto: CreateOrderDto, actorId?: string) {
    // O1: the customer must exist, be active and not merged.
    const customer = await this.orderRepository.findCustomerById(
      dto.customerId,
    );
    if (!customer) throw new BadRequestException('Customer not found');
    if (customer.mergedIntoId) {
      throw new BadRequestException(
        'Customer was merged into another customer; use the surviving customer',
      );
    }
    if (!customer.isActive) {
      throw new BadRequestException('Customer is inactive');
    }

    // TASK-13 WP-A (D18): website orders cannot take more than is available;
    // direct orders may, with a warning.
    const requested = new Map<string, number>();
    for (const i of dto.items)
      requested.set(
        i.productId,
        Number(((requested.get(i.productId) ?? 0) + i.quantity).toFixed(2)),
      );
    const productIds = [...requested.keys()];
    const short = (rows: { productId: string; available: number }[]) =>
      rows
        .filter((r) => requested.get(r.productId)! > r.available)
        .map((r) => ({
          productId: r.productId,
          requested: requested.get(r.productId)!,
          available: r.available,
        }));
    const warnings =
      dto.orderType === OrderType.WEBSITE
        ? []
        : short(await this.orderRepository.availability(productIds));

    // A new order starts as PENDING (a draft), or CONFIRMED with "Save and confirm" (TASK-27).
    // The client must not create an already dispatched order.
    const order = await this.orderRepository.createOrder({
      customerId: dto.customerId,
      orderType: dto.orderType,
      notes: dto.notes,
      status: dto.confirm ? OrderStatus.CONFIRMED : OrderStatus.PENDING,
      shippingCharge: dto.shippingCharge,
      actorId,
      items: dto.items.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
      })),
      guard:
        dto.orderType === OrderType.WEBSITE
          ? async (tx) => {
              await this.orderRepository.lockProducts(tx, productIds);
              const over = short(
                await this.orderRepository.availability(productIds, tx),
              );
              if (over.length) {
                const p = await tx.product.findUnique({
                  where: { id: over[0].productId },
                  select: { productName: true, variantOrSize: true },
                });
                throw new ConflictException(
                  `Not enough stock for ${p ? `${p.productName} ${p.variantOrSize}` : over[0].productId}: ${over[0].available} available`,
                );
              }
            }
          : undefined,
    });
    return { ...withDerivedStatuses(order), warnings };
  }

  /** TASK-27: one shipping charge per order; an existing invoice needs a yes. */
  async setShipping(
    id: string,
    amount: number,
    updateInvoice?: boolean,
    actorId?: string,
  ) {
    await this.orderRepository.setShipping(id, amount, {
      actorId,
      updateInvoice,
    });
    return this.getOrderById(id);
  }

  /**
   * O4. Without page/pageSize the full filtered list is returned (other modules —
   * dispatch, packaging, invoices, payments, dashboard — read every order).
   */
  async getAllOrders(query: ListOrdersDto = {}) {
    const paged = query.page !== undefined || query.pageSize !== undefined;
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const { total, records } = await this.orderRepository.findAllOrders(
      query,
      paged ? { skip: (page - 1) * pageSize, take: pageSize } : undefined,
    );
    return { total, records: records.map((o) => withDerivedStatuses(o)) };
  }

  async getOrderById(id: string) {
    const order = await this.orderRepository.findOrderById(id);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const packedBy = order.packaging
      ? await this.orderRepository.findPackedBy(order.packaging.id)
      : null;
    const packedLines = await this.orderRepository.findPackedLines(id);
    return { ...withDerivedStatuses(order), packedBy, packedLines };
  }

  /** TASK-13 WP-A: saleable, committed (open orders not packed) and available. */
  async getAvailability(productIds: string[]) {
    return this.orderRepository.availability(productIds);
  }

  async updateOrderStatus(
    id: string,
    status: OrderStatus,
    actorId?: string,
    role?: UserRole,
  ) {
    const order = await this.orderRepository.findOrderById(id);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    // Repeating the current status is safe and idempotent.
    if (order.status === status) {
      return withDerivedStatuses(order);
    }

    const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
      PENDING: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
      CONFIRMED: [OrderStatus.DISPATCHED, OrderStatus.CANCELLED],
      DISPATCHED: [OrderStatus.DELIVERED],
      DELIVERED: [],
      CANCELLED: [],
    };

    if (!allowedTransitions[order.status].includes(status)) {
      throw new BadRequestException(
        `Invalid order status transition: ${order.status} -> ${status}`,
      );
    }

    // TASK-13 WP-A (D19): a packed order took stock out; only the Owner may
    // cancel it before dispatch, and the stock goes back to the same batches.
    if (
      status === OrderStatus.CANCELLED &&
      order.packaging?.status === PackagingStatus.PACKED
    ) {
      if (
        order.dispatch?.status === DispatchStatus.DISPATCHED ||
        order.dispatch?.status === DispatchStatus.DELIVERED
      ) {
        throw new ConflictException('A dispatched order cannot be cancelled');
      }
      if (role !== UserRole.ADMIN) {
        throw new ForbiddenException(
          'Only the Owner can cancel a packed order (its stock goes back)',
        );
      }
      if (!actorId) throw new BadRequestException('Actor is required');
      return withDerivedStatuses(
        await this.orderRepository.cancelWithReturn(id, actorId),
      );
    }

    if (status === OrderStatus.DISPATCHED) {
      const dispatchable = canDispatch(order);
      if (!dispatchable.ok) throw new ConflictException(dispatchable.reason);

      if (order.packaging?.status !== PackagingStatus.PACKED) {
        throw new BadRequestException(
          'Order must be packed before it can be dispatched',
        );
      }

      if (order.dispatch?.status !== DispatchStatus.DISPATCHED) {
        throw new BadRequestException(
          'Dispatch record must be marked DISPATCHED before updating the order',
        );
      }
    }

    if (status === OrderStatus.DELIVERED) {
      if (order.dispatch?.status !== DispatchStatus.DELIVERED) {
        throw new BadRequestException(
          'Dispatch record must be marked DELIVERED before completing the order',
        );
      }
    }

    return withDerivedStatuses(
      await this.orderRepository.updateOrderStatus(id, status, {
        actorId,
        from: order.status,
      }),
    );
  }
}
