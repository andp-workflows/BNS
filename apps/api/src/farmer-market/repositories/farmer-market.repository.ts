import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  FarmerMarketMovementType,
  Prisma,
  StockMovementType,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { findOrCreateCustomer } from '../../customers/match';
import { normalizePhone } from '../../customers/phone';
import { PrismaService } from '../../prisma/prisma.service';
import { assertMarketAvailable, marketDayLines } from '../market-stock';
import { marketProductTotals } from '../product-totals';

/**
 * Create a farmer-market order inside a transaction, linking a Customer when the
 * phone normalizes to a valid number (src/customers/match.ts rule).
 * customerName/customerPhone stay as typed. Shared by order create, walk-in
 * entry and the pre-order import.
 */
export async function createMarketOrderTx(
  tx: Prisma.TransactionClient,
  data: {
    marketDayId: string;
    userId: string;
    orderType: 'PRE_ORDER' | 'WALK_IN';
    customerName: string;
    customerPhone?: string;
    createdAt?: Date;
  },
) {
  const customerId = normalizePhone(data.customerPhone)
    ? (
        await findOrCreateCustomer(tx, {
          name: data.customerName,
          phoneRaw: data.customerPhone,
          createdById: data.userId,
        })
      ).customerId
    : null;

  return tx.farmerMarketOrder.create({
    data: {
      marketDayId: data.marketDayId,
      userId: data.userId,
      orderType: data.orderType,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      customerId,
      ...(data.createdAt ? { createdAt: data.createdAt } : {}),
    },
  });
}

@Injectable()
export class FarmerMarketRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createMarketDay(marketDate: Date, venue: string) {
    return this.prisma.marketDay.create({
      data: {
        marketDate,
        venue,
      },
    });
  }

  async findAllMarketDays() {
    return this.prisma.marketDay.findMany({
      orderBy: {
        marketDate: 'desc',
      },
    });
  }

  async findMarketDayById(id: string) {
    return this.prisma.marketDay.findUnique({
      where: {
        id,
      },
    });
  }

  async findMarketDayByDateAndVenue(marketDate: Date, venue: string) {
    return this.prisma.marketDay.findUnique({
      where: {
        marketDate_venue: { marketDate, venue },
      },
    });
  }

  /** Venue change and its audit entry in one transaction. */
  async updateMarketDayVenue(
    id: string,
    venue: string,
    audit: { actorId: string; from: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const day = await tx.marketDay.update({ where: { id }, data: { venue } });
      await AuditService.record(
        tx,
        audit.actorId,
        'market-day.venue',
        'MarketDay',
        id,
        { venue: audit.from },
        { venue },
      );
      return day;
    });
  }

  /** Status change and its audit entry in one transaction (F2). */
  async updateMarketDayStatus(
    id: string,
    status: 'DRAFT' | 'LOCKED' | 'CLOSED',
    audit?: { actorId: string; from: string; extra?: Record<string, unknown> },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const day = await tx.marketDay.update({
        where: {
          id,
        },
        data: {
          status,
        },
      });
      if (audit) {
        await AuditService.record(
          tx,
          audit.actorId,
          'market-day.status',
          'MarketDay',
          id,
          { status: audit.from },
          { status, ...(audit.extra ?? {}) },
        );
      }
      return day;
    });
  }

  async createOrder(data: {
    marketDayId: string;
    userId: string;
    orderType: 'PRE_ORDER' | 'WALK_IN';
    customerName: string;
    customerPhone?: string;
  }) {
    return this.prisma.$transaction((tx) => createMarketOrderTx(tx, data));
  }

  async findOrderById(id: string) {
    return this.prisma.farmerMarketOrder.findUnique({
      where: {
        id,
      },
      include: {
        items: true,
      },
    });
  }

  async findProductById(id: string) {
    return this.prisma.product.findUnique({
      where: {
        id,
      },
    });
  }

  async findOrdersByMarketDay(marketDayId: string) {
    return this.prisma.farmerMarketOrder.findMany({
      where: {
        marketDayId,
      },
      include: {
        items: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async createOrderItem(data: {
    orderId: string;
    productId: string;
    quantity: number;
  }) {
    // TASK-21 WP-C: keep the price the line was taken at.
    const product = await this.prisma.product.findUnique({
      where: { id: data.productId },
      select: { sellingPrice: true },
    });
    return this.prisma.farmerMarketOrderItem.create({
      data: {
        orderId: data.orderId,
        productId: data.productId,
        quantity: data.quantity,
        unitPrice: product?.sellingPrice ?? null,
      },
    });
  }

  async createMarketStock(data: {
    marketDayId: string;
    productId: string;
    batchId: string;
    quantitySent: number;
    userId: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.batch.findFirst({
        where: {
          id: data.batchId,
          productId: data.productId,
        },
        select: {
          id: true,
          expiryDate: true,
        },
      });

      if (!batch) {
        throw new BadRequestException('Batch is invalid');
      }

      if (batch.expiryDate < new Date()) {
        throw new BadRequestException(
          'Expired batches cannot be sent to farmer market',
        );
      }

      const stockUpdate = await tx.batch.updateMany({
        where: {
          id: data.batchId,
          productId: data.productId,
          currentQuantity: {
            gte: data.quantitySent,
          },
        },
        data: {
          currentQuantity: {
            decrement: data.quantitySent,
          },
        },
      });

      if (stockUpdate.count !== 1) {
        throw new BadRequestException('Insufficient stock or batch is invalid');
      }

      const marketStock = await tx.marketStock.create({
        data: {
          marketDayId: data.marketDayId,
          productId: data.productId,
          batchId: data.batchId,
          quantitySent: data.quantitySent,
        },
      });

      await tx.stockMovement.create({
        data: {
          batchId: data.batchId,
          productId: data.productId,
          userId: data.userId,
          marketDayId: data.marketDayId,
          movementType: 'OUT',
          quantity: data.quantitySent,
          note: `Stock sent to farmer market. Market Day ID: ${data.marketDayId}`,
        },
      });

      return marketStock;
    });
  }

  async createFarmerMarketMovement(data: {
    marketDayId: string;
    productId: string;
    batchId: string;
    movementType: FarmerMarketMovementType;
    quantity: number;
    userId: string;
    note?: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      if (
        data.movementType === 'SOLD' ||
        data.movementType === 'PENDING_PAYMENT'
      ) {
        throw new BadRequestException(
          'Sold and pending payment movements must be recorded through Sales',
        );
      }

      // F4: never exceed what is left of the stock sent (rows locked in this tx).
      await assertMarketAvailable(
        tx,
        data.marketDayId,
        data.productId,
        data.batchId,
        data.quantity,
      );

      const movementTypeMap: Record<
        FarmerMarketMovementType,
        StockMovementType
      > = {
        SOLD: 'OUT',
        PENDING_PAYMENT: 'OUT',
        GIFT: 'GIFT',
        SAMPLE: 'SAMPLE',
        DAMAGED: 'DAMAGE',
        RETURNED: 'RETURN',
      };

      if (data.movementType === 'RETURNED') {
        const batchUpdate = await tx.batch.updateMany({
          where: {
            id: data.batchId,
            productId: data.productId,
          },
          data: {
            currentQuantity: {
              increment: data.quantity,
            },
          },
        });

        if (batchUpdate.count !== 1) {
          throw new NotFoundException('Batch not found');
        }
      }

      return tx.stockMovement.create({
        data: {
          marketDayId: data.marketDayId,
          productId: data.productId,
          batchId: data.batchId,
          userId: data.userId,
          movementType: movementTypeMap[data.movementType],
          quantity: data.quantity,
          note: data.note ?? `Farmer market movement: ${data.movementType}`,
        },
      });
    });
  }

  async findMarketStocksByMarketDay(marketDayId: string) {
    return this.prisma.marketStock.findMany({
      where: { marketDayId },
      orderBy: { createdAt: 'desc' },
      include: {
        product: { select: { productName: true, variantOrSize: true } },
        batch: { select: { batchNumber: true, expiryDate: true } },
      },
    });
  }

  async findBatchById(id: string) {
    return this.prisma.batch.findUnique({
      where: { id },
    });
  }

  /** Per product batch sent to this day: sent, sold, …, remaining, unaccounted. */
  getProductTotals(marketDayId: string) {
    return marketProductTotals(this.prisma, marketDayId);
  }

  async getMarketDayLines(marketDayId: string) {
    return marketDayLines(this.prisma, marketDayId);
  }

  /**
   * F6 walk-in: one WALK_IN order (customer linked by phone), its items, and one
   * FARMER_MARKET Sale per line, all in ONE transaction with the F4 check per line.
   * A PENDING amount is split across lines by line value.
   */
  async createWalkIn(data: {
    marketDayId: string;
    userId: string;
    customerName: string;
    customerPhone?: string;
    lines: { productId: string; batchId: string; quantity: number }[];
    payment: {
      status: 'PAID' | 'PENDING';
      mode?: 'CASH' | 'UPI' | 'HDFC';
      pendingAmount?: number;
    };
  }) {
    const round2 = (n: number) => Math.round(n * 100) / 100;
    // Lock rows in a stable order so parallel walk-ins cannot deadlock.
    const lines = [...data.lines].sort((a, b) =>
      `${a.productId}|${a.batchId}`.localeCompare(
        `${b.productId}|${b.batchId}`,
      ),
    );

    return this.prisma.$transaction(
      async (tx) => {
        const order = await createMarketOrderTx(tx, {
          marketDayId: data.marketDayId,
          userId: data.userId,
          orderType: 'WALK_IN',
          customerName: data.customerName,
          customerPhone: data.customerPhone,
        });

        const products = await tx.product.findMany({
          where: { id: { in: lines.map((l) => l.productId) } },
          select: { id: true, sellingPrice: true },
        });
        const price = new Map(
          products.map((p) => [p.id, Number(p.sellingPrice)]),
        );
        const values = lines.map((l) =>
          round2(l.quantity * (price.get(l.productId) ?? 0)),
        );
        const total = round2(values.reduce((s, v) => s + v, 0));
        const pendingTotal =
          data.payment.status === 'PENDING'
            ? round2(data.payment.pendingAmount ?? total)
            : 0;

        let pendingLeft = pendingTotal;
        const sales: Awaited<ReturnType<typeof tx.sale.create>>[] = [];
        for (const [i, line] of lines.entries()) {
          await assertMarketAvailable(
            tx,
            data.marketDayId,
            line.productId,
            line.batchId,
            line.quantity,
          );
          const unitPrice = price.get(line.productId) ?? 0;
          await tx.farmerMarketOrderItem.create({
            data: {
              orderId: order.id,
              productId: line.productId,
              quantity: line.quantity,
              unitPrice,
            },
          });

          const last = i === lines.length - 1;
          const share = last
            ? pendingLeft
            : total > 0
              ? round2((pendingTotal * values[i]) / total)
              : 0;
          pendingLeft = round2(pendingLeft - share);
          const pending = share > 0;

          const sale = await tx.sale.create({
            data: {
              source: 'FARMER_MARKET',
              farmerMarketOrderId: order.id,
              productId: line.productId,
              batchId: line.batchId,
              quantity: line.quantity,
              unitPrice, // TASK-21 WP-C: the price at the time of the sale
              paymentStatus: pending ? 'PENDING' : 'PAID',
              pendingAmount: share,
            },
          });
          if (!pending && data.payment.mode && values[i] > 0) {
            await tx.salePaymentTransaction.create({
              data: {
                saleId: sale.id,
                amount: values[i],
                mode: data.payment.mode,
              },
            });
          }
          sales.push(sale);
        }

        return { order, sales, total, pendingAmount: pendingTotal };
      },
      { timeout: 20_000, maxWait: 20_000 },
    );
  }
}
