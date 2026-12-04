import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  OrderStatus,
  OrderType,
  Prisma,
  StockMovementType,
} from '@prisma/client';

import { applyStockMovement } from '../../inventory/repositories/inventory.repository';

import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ORDER_INCLUDE, OrderFilters, orderWhere } from '../order-status';

@Injectable()
export class OrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findCustomerById(id: string) {
    return this.prisma.customer.findUnique({
      where: { id },
      select: { id: true, isActive: true, mergedIntoId: true },
    });
  }

  async createOrder(data: {
    customerId: string;
    orderType: OrderType;
    notes?: string;
    status: OrderStatus;
    actorId?: string;
    items: {
      productId: string;
      quantity: number;
    }[];
    /** TASK-13 WP-A: runs first inside the create transaction (website stock check). */
    guard?: (tx: Prisma.TransactionClient) => Promise<void>;
  }) {
    const productIds = [...new Set(data.items.map((item) => item.productId))];

    const products = await this.prisma.product.findMany({
      where: {
        id: { in: productIds },
        isActive: true,
      },
      select: {
        id: true,
        sellingPrice: true,
      },
    });

    const productsById = new Map(
      products.map((product) => [product.id, product]),
    );

    const missingOrInactiveProduct = data.items.find(
      (item) => !productsById.has(item.productId),
    );

    if (missingOrInactiveProduct) {
      throw new BadRequestException(
        `Product ${missingOrInactiveProduct.productId} does not exist or is inactive`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      if (data.guard) await data.guard(tx);
      const order = await tx.order.create({
        data: {
          customerId: data.customerId,
          orderType: data.orderType,
          notes: data.notes,
          status: data.status,
          items: {
            create: data.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              unitPrice: productsById.get(item.productId)!.sellingPrice,
            })),
          },
        },
        include: ORDER_INCLUDE,
      });
      // O5: order history.
      await AuditService.record(
        tx,
        data.actorId,
        'order.create',
        'Order',
        order.id,
        null,
        {
          status: order.status,
          orderType: order.orderType,
          customerId: order.customerId,
        },
      );
      return order;
    });
  }

  async findAllOrders(
    filters: OrderFilters = {},
    page?: { skip: number; take: number },
  ) {
    const where = orderWhere(filters);
    const [total, records] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        include: ORDER_INCLUDE,
        orderBy: { createdAt: 'desc' },
        ...(page ?? {}),
      }),
    ]);
    return { total, records };
  }

  async findOrderById(id: string) {
    return await this.prisma.order.findUnique({
      where: {
        id,
      },
      include: ORDER_INCLUDE,
    });
  }

  /**
   * TASK-13 WP-A (D18): per product, saleable stock (unexpired batches, the same
   * rule as the stock summary), committed (PENDING/CONFIRMED orders not packed
   * yet) and available = max(saleable − committed, 0).
   */
  async availability(
    productIds: string[],
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const [stock, open] = await Promise.all([
      db.batch.groupBy({
        by: ['productId'],
        where: {
          productId: { in: productIds },
          expiryDate: { gte: new Date() },
        },
        _sum: { currentQuantity: true },
      }),
      db.orderItem.groupBy({
        by: ['productId'],
        where: {
          productId: { in: productIds },
          order: {
            status: { in: [OrderStatus.PENDING, OrderStatus.CONFIRMED] },
            OR: [
              { packaging: { is: null } },
              { packaging: { is: { status: 'PENDING' } } },
            ],
          },
        },
        _sum: { quantity: true },
      }),
    ]);
    return productIds.map((productId) => {
      const saleableStock = Number(
        stock.find((s) => s.productId === productId)?._sum.currentQuantity ?? 0,
      );
      const committed = Number(
        open.find((o) => o.productId === productId)?._sum.quantity ?? 0,
      );
      return {
        productId,
        saleableStock,
        committed,
        available: Math.max(Number((saleableStock - committed).toFixed(2)), 0),
      };
    });
  }

  /** Serialises website orders per product until the transaction ends. */
  async lockProducts(tx: Prisma.TransactionClient, productIds: string[]) {
    for (const id of [...new Set(productIds)].sort()) {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))::text AS locked`;
    }
  }

  /** TASK-13 WP-A: the batches and quantities this order was packed from. */
  async findPackedLines(orderId: string) {
    const sales = await this.prisma.sale.findMany({
      where: { orderId, stockMovementId: { not: null } },
      orderBy: { createdAt: 'asc' },
      select: {
        productId: true,
        quantity: true,
        batch: { select: { id: true, batchNumber: true, expiryDate: true } },
      },
    });
    return sales.map((s) => ({
      productId: s.productId,
      batchId: s.batch?.id ?? null,
      batchNumber: s.batch?.batchNumber ?? null,
      expiryDate: s.batch?.expiryDate ?? null,
      quantity: Number(s.quantity),
    }));
  }

  /**
   * TASK-13 WP-A (D19): cancel a packed, not dispatched order and put the stock
   * back into the same batches (RETURN), in one transaction.
   */
  async cancelWithReturn(id: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: { id, status: OrderStatus.CONFIRMED },
        data: { status: OrderStatus.CANCELLED },
      });
      if (claimed.count !== 1) {
        throw new ConflictException('This order can no longer be cancelled');
      }
      const order = await tx.order.findUniqueOrThrow({
        where: { id },
        select: { customerId: true },
      });
      const sales = await tx.sale.findMany({
        where: { orderId: id, stockMovementId: { not: null } },
        select: { productId: true, batchId: true, quantity: true },
      });
      const returned: {
        productId: string;
        batchId: string;
        quantity: number;
      }[] = [];
      for (const s of sales) {
        if (!s.batchId) continue;
        await applyStockMovement(tx, {
          batchId: s.batchId,
          productId: s.productId,
          userId: actorId,
          movementType: StockMovementType.RETURN,
          quantity: Number(s.quantity),
          customerId: order.customerId,
          note: `Order ${id.slice(0, 8)} cancelled`,
        });
        returned.push({
          productId: s.productId,
          batchId: s.batchId,
          quantity: Number(s.quantity),
        });
      }
      await AuditService.record(
        tx,
        actorId,
        'order.status',
        'Order',
        id,
        { status: OrderStatus.CONFIRMED },
        { status: OrderStatus.CANCELLED },
      );
      await AuditService.record(
        tx,
        actorId,
        'order.cancel_return',
        'Order',
        id,
        null,
        { returned },
      );
      return tx.order.findUniqueOrThrow({
        where: { id },
        include: ORDER_INCLUDE,
      });
    });
  }

  /** D2: who packed this order and when (from the audit log). */
  async findPackedBy(packagingId: string) {
    const entry = await this.prisma.auditLog.findFirst({
      where: {
        entityType: 'Packaging',
        entityId: packagingId,
        action: 'packaging.packed',
      },
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: { fullName: true } } },
    });
    return entry ? { name: entry.actor.fullName, at: entry.createdAt } : null;
  }

  async updateOrderStatus(
    id: string,
    status: OrderStatus,
    audit?: { actorId?: string; from: OrderStatus },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.update({
        where: { id },
        data: { status },
        include: ORDER_INCLUDE,
      });
      if (audit) {
        await AuditService.record(
          tx,
          audit.actorId,
          'order.status',
          'Order',
          id,
          { status: audit.from },
          { status },
        );
      }
      return order;
    });
  }
}
