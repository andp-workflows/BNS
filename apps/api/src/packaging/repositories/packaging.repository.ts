import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  OrderType,
  PackagingStatus,
  Prisma,
  SaleSource,
  StockMovementType,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { applyStockMovement } from '../../inventory/repositories/inventory.repository';
import { PrismaService } from '../../prisma/prisma.service';

const PACKAGING_INCLUDE = {
  order: {
    include: {
      customer: true,
      items: { include: { product: true } },
      payment: true,
      invoice: true,
      dispatch: true,
    },
  },
} satisfies Prisma.PackagingInclude;

@Injectable()
export class PackagingRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.PackagingCreateInput) {
    return this.prisma.packaging.create({
      data,
      include: {
        order: {
          include: {
            customer: true,
            items: {
              include: {
                product: true,
              },
            },
            payment: true,
            invoice: true,
            dispatch: true,
          },
        },
      },
    });
  }

  async findAll() {
    return this.prisma.packaging.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        order: {
          include: {
            customer: true,
            items: {
              include: {
                product: true,
              },
            },
            payment: true,
            invoice: true,
            dispatch: true,
          },
        },
      },
    });
  }

  async findById(id: string) {
    return this.prisma.packaging.findUnique({
      where: { id },
      include: {
        order: {
          include: {
            customer: true,
            items: {
              include: {
                product: true,
              },
            },
            payment: true,
            invoice: true,
            dispatch: true,
          },
        },
      },
    });
  }

  async findByOrderId(orderId: string) {
    return this.prisma.packaging.findUnique({
      where: { orderId },
    });
  }

  async updateStatus(id: string, status: PackagingStatus, actorId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const packaging = await tx.packaging.update({
        where: { id },
        data: {
          status,
          ...(status === PackagingStatus.PACKED
            ? { packagingDate: new Date() }
            : {}),
        },
        include: {
          order: {
            include: {
              customer: true,
              items: {
                include: {
                  product: true,
                },
              },
              payment: true,
              invoice: true,
              dispatch: true,
            },
          },
        },
      });
      await AuditService.record(
        tx,
        actorId,
        'packaging.packed',
        'Packaging',
        id,
        { status: 'PENDING' },
        { status, orderId: packaging.orderId },
      );
      return packaging;
    });
  }

  /** TASK-13 WP-A: unexpired batches with stock, by expiry (display order only). */
  async findPackableBatches(productIds: string[], now: Date) {
    return this.prisma.batch.findMany({
      where: {
        productId: { in: productIds },
        currentQuantity: { gt: 0 },
        expiryDate: { gte: now },
      },
      orderBy: [{ expiryDate: 'asc' }, { batchNumber: 'asc' }],
      select: {
        id: true,
        productId: true,
        batchNumber: true,
        expiryDate: true,
        currentQuantity: true,
      },
    });
  }

  /** Order-linked sales that already took stock out (legacy path). */
  async countStockSales(orderId: string) {
    return this.prisma.sale.count({
      where: { orderId, stockMovementId: { not: null } },
    });
  }

  /**
   * TASK-13 WP-A, one transaction: claim the packaging (PENDING → PACKED, so a
   * second pack cannot run), then per line an OUT movement through the shared
   * guarded decrement and an order-linked Sale; the audit entry carries the lines.
   */
  async packWithStock(input: {
    packagingId: string;
    order: { id: string; orderType: OrderType; customerId: string };
    actorId: string;
    lines: { productId: string; batchId: string; quantity: number }[];
    products: Map<string, string>;
  }) {
    const { packagingId, order, actorId, lines, products } = input;
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.packaging.updateMany({
        where: { id: packagingId, status: PackagingStatus.PENDING },
        data: { status: PackagingStatus.PACKED, packagingDate: new Date() },
      });
      if (claimed.count !== 1) {
        throw new ConflictException('This order is already packed');
      }
      const now = new Date();
      // TASK-21 WP-C: each sale keeps the price its order item was sold at.
      const orderPrices = new Map(
        (
          await tx.orderItem.findMany({
            where: { orderId: order.id },
            select: { productId: true, unitPrice: true },
          })
        ).map((i) => [i.productId, i.unitPrice]),
      );
      const recorded: {
        productId: string;
        batchId: string;
        batchNumber: string;
        quantity: number;
        stockMovementId: string;
        saleId: string;
      }[] = [];
      for (const l of lines) {
        const name = products.get(l.productId) ?? l.productId;
        const batch = await tx.batch.findUnique({
          where: { id: l.batchId },
          select: {
            productId: true,
            batchNumber: true,
            expiryDate: true,
            currentQuantity: true,
          },
        });
        if (!batch || batch.productId !== l.productId) {
          throw new BadRequestException(`That batch is not for ${name}`);
        }
        if (batch.expiryDate < now) {
          throw new BadRequestException(
            `Batch ${batch.batchNumber} is expired and cannot be packed`,
          );
        }
        let movement: { id: string };
        try {
          movement = await applyStockMovement(tx, {
            batchId: l.batchId,
            productId: l.productId,
            userId: actorId,
            movementType: StockMovementType.OUT,
            quantity: l.quantity,
            customerId: order.customerId,
            note: `Order ${order.id.slice(0, 8)} packed`,
          });
        } catch (e) {
          if (e instanceof BadRequestException) {
            const left = await tx.batch.findUnique({
              where: { id: l.batchId },
              select: { currentQuantity: true },
            });
            throw new ConflictException(
              `Only ${Number(left?.currentQuantity ?? 0)} left in batch ${batch.batchNumber} of ${name}`,
            );
          }
          throw e;
        }
        const sale = await tx.sale.create({
          data: {
            source:
              order.orderType === OrderType.WEBSITE
                ? SaleSource.WEBSITE
                : SaleSource.DIRECT,
            orderId: order.id,
            productId: l.productId,
            batchId: l.batchId,
            quantity: l.quantity,
            unitPrice: orderPrices.get(l.productId) ?? null,
            pendingAmount: 0,
            stockMovementId: movement.id,
          },
        });
        recorded.push({
          productId: l.productId,
          batchId: l.batchId,
          batchNumber: batch.batchNumber,
          quantity: l.quantity,
          stockMovementId: movement.id,
          saleId: sale.id,
        });
      }
      await AuditService.record(
        tx,
        actorId,
        'packaging.packed',
        'Packaging',
        packagingId,
        { status: 'PENDING' },
        {
          status: PackagingStatus.PACKED,
          orderId: order.id,
          units: Number(
            recorded.reduce((n, r) => n + r.quantity, 0).toFixed(2),
          ),
          lines: recorded,
        },
      );
      return tx.packaging.findUniqueOrThrow({
        where: { id: packagingId },
        include: PACKAGING_INCLUDE,
      });
    });
  }

  async findOrderForPackaging(orderId: string) {
    return this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        status: true,
      },
    });
  }
}
