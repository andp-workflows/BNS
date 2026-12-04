import { Injectable } from '@nestjs/common';
import { Prisma, PaymentMode } from '@prisma/client';
import { assertMarketAvailable } from '../../farmer-market/market-stock';
import { AuditService } from '../../audit/audit.service';
import { MARKET_DUE_WHERE } from '../../payment/dues';
import { PrismaService } from '../../prisma/prisma.service';

const SALE_INCLUDE = {
  order: { include: { customer: true, payment: true } },
  farmerMarketOrder: true,
  product: true,
  batch: true,
  stockMovement: true,
} satisfies Prisma.SaleInclude;

@Injectable()
export class SalesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * When `marketGuard` is given (FARMER_MARKET sale), the F4 stock-sent check and
   * the insert run in ONE transaction with the market-stock rows locked.
   */
  async create(
    data: Prisma.SaleCreateInput,
    marketGuard?: {
      marketDayId: string;
      productId: string;
      batchId: string;
      quantity: number;
    },
  ) {
    if (marketGuard) {
      return this.prisma.$transaction(async (tx) => {
        await assertMarketAvailable(
          tx,
          marketGuard.marketDayId,
          marketGuard.productId,
          marketGuard.batchId,
          marketGuard.quantity,
        );
        return tx.sale.create({ data, include: SALE_INCLUDE });
      });
    }
    return this.prisma.sale.create({
      data,
      include: {
        order: {
          include: {
            customer: true,
            payment: true,
          },
        },
        farmerMarketOrder: true,
        product: true,
        batch: true,
        stockMovement: true,
      },
    });
  }

  async findAll() {
    return this.prisma.sale.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        order: {
          include: {
            customer: true,
            payment: true,
          },
        },
        farmerMarketOrder: true,
        product: true,
        batch: true,
        stockMovement: true,
      },
    });
  }

  async findById(id: string) {
    return this.prisma.sale.findUnique({
      where: { id },
      include: {
        order: {
          include: {
            customer: true,
            payment: true,
          },
        },
        farmerMarketOrder: true,
        product: true,
        batch: true,
        stockMovement: true,
      },
    });
  }

  async findPendingPayments(marketDayId?: string) {
    return this.prisma.sale.findMany({
      // TASK-08 P1: market / walk-in dues only (one source per sale).
      where: {
        ...MARKET_DUE_WHERE,
        ...(marketDayId ? { farmerMarketOrder: { marketDayId } } : {}),
      },
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        order: {
          include: {
            customer: true,
            payment: true,
          },
        },
        farmerMarketOrder: {
          include: {
            marketDay: true,
          },
        },
        product: true,
        batch: true,
      },
    });
  }

  /**
   * P4: race-safe collection. ONE conditional UPDATE decrements the pending amount
   * only while enough is still pending, so two parallel collections can never both
   * succeed. Status, transaction and audit entry are written in the same tx.
   */
  async clearSalePayment(
    id: string,
    amountReceived: number,
    mode: PaymentMode,
    reference?: string,
    actorId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const received = new Prisma.Decimal(amountReceived);
      const claimed = await tx.sale.updateMany({
        where: {
          id,
          paymentStatus: 'PENDING',
          pendingAmount: { gte: received },
        },
        data: { pendingAmount: { decrement: received } },
      });

      if (claimed.count === 0) {
        const exists = await tx.sale.count({ where: { id } });
        throw new Error(exists ? 'AMOUNT_EXCEEDS_PENDING' : 'SALE_NOT_FOUND');
      }

      const after = await tx.sale.findUniqueOrThrow({ where: { id } });
      const remaining = new Prisma.Decimal(after.pendingAmount.toString());

      await tx.salePaymentTransaction.create({
        data: {
          saleId: id,
          amount: received,
          mode,
          reference: reference?.trim() || null,
        },
      });

      await AuditService.record(
        tx,
        actorId,
        'sale.payment',
        'Sale',
        id,
        { pendingAmount: remaining.plus(received).toNumber() },
        {
          pendingAmount: remaining.toNumber(),
          received: received.toNumber(),
          mode,
        },
      );

      return tx.sale.update({
        where: { id },
        data: {
          paymentStatus: remaining.lessThanOrEqualTo(0) ? 'PAID' : 'PENDING',
        },
        include: {
          order: {
            include: {
              customer: true,
              payment: true,
            },
          },
          farmerMarketOrder: true,
          product: true,
          batch: true,
          paymentTransactions: {
            orderBy: { paymentDate: 'desc' },
          },
        },
      });
    });
  }

  /** TASK-13 WP-A: packed orders get their sales at packing. */
  async isOrderPacked(orderId: string) {
    const p = await this.prisma.packaging.findUnique({
      where: { orderId },
      select: { status: true },
    });
    return p?.status === 'PACKED';
  }

  async findOrderById(id: string) {
    return this.prisma.order.findUnique({
      where: { id },
    });
  }

  async findFarmerMarketOrderById(id: string) {
    return this.prisma.farmerMarketOrder.findUnique({
      where: { id },
      include: { marketDay: { select: { id: true, status: true } } },
    });
  }

  /** TASK-21 WP-C: the price an order kept for a product (order-linked sales use it). */
  async findOrderItemPrice(orderId: string, productId: string) {
    const item = await this.prisma.orderItem.findFirst({
      where: { orderId, productId },
      select: { unitPrice: true },
    });
    return item?.unitPrice ?? null;
  }

  async findProductById(id: string) {
    return this.prisma.product.findUnique({
      where: { id },
    });
  }

  async findBatchById(id: string) {
    return this.prisma.batch.findUnique({
      where: { id },
    });
  }

  async findStockMovementById(id: string) {
    return this.prisma.stockMovement.findUnique({
      where: { id },
    });
  }

  async findPaymentHistory(saleId: string) {
    return this.prisma.salePaymentTransaction.findMany({
      where: { saleId },
      orderBy: { paymentDate: 'desc' },
    });
  }

  async getPaymentReport(filters: {
    fromDate?: string;
    toDate?: string;
    mode?: PaymentMode;
  }) {
    const startDate = filters.fromDate
      ? new Date(`${filters.fromDate}T00:00:00.000Z`)
      : undefined;

    const endDate = filters.toDate
      ? new Date(`${filters.toDate}T23:59:59.999Z`)
      : undefined;

    return this.prisma.salePaymentTransaction.findMany({
      where: {
        ...(filters.mode ? { mode: filters.mode } : {}),
        paymentDate: {
          ...(startDate ? { gte: startDate } : {}),
          ...(endDate ? { lte: endDate } : {}),
        },
      },
      orderBy: {
        paymentDate: 'desc',
      },
      include: {
        sale: {
          include: {
            product: true,
            order: {
              include: {
                customer: true,
              },
            },
            farmerMarketOrder: true,
          },
        },
      },
    });
  }
}
