import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  FarmerMarketMovementType,
  Prisma,
  StockMovementType,
} from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { openPreOrders, withSharedStock } from '../../common/shared-stock';
import { findOrCreateCustomer } from '../../customers/match';
import { normalizePhone } from '../../customers/phone';
import { PrismaService } from '../../prisma/prisma.service';
import {
  assertFreeToSell,
  assertMarketAvailable,
  marketDayLines,
} from '../market-stock';
import { marketProductTotals } from '../product-totals';

/** TASK-27: the car and pickup point used when a caller names none (the first of the day). */
export async function stopFor(
  tx: Prisma.TransactionClient,
  marketDayId: string,
  want: { routeId?: string | null; pickupPointId?: string | null } = {},
) {
  if (want.pickupPointId) {
    const p = await tx.marketPickupPoint.findFirst({
      where: { id: want.pickupPointId, marketDayId },
    });
    if (!p)
      throw new BadRequestException(
        'Choose a pickup point of this market day.',
      );
    return { pickupPointId: p.id, routeId: want.routeId ?? p.routeId };
  }
  if (want.routeId) return { routeId: want.routeId, pickupPointId: null };
  const p = await tx.marketPickupPoint.findFirst({
    where: { marketDayId },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  return { routeId: p?.routeId ?? null, pickupPointId: p?.id ?? null };
}

/** The price a line is taken at: today's Product Master price. */
export async function pricesOf(
  tx: Prisma.TransactionClient,
  productIds: string[],
) {
  const rows = await tx.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, sellingPrice: true },
  });
  return new Map(rows.map((p) => [p.id, Number(p.sellingPrice)]));
}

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
    routeId?: string | null;
    pickupPointId?: string | null;
    importKey?: string;
    note?: string;
  },
) {
  const stop = await stopFor(tx, data.marketDayId, data);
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
      ...stop,
      importKey: data.importKey,
      note: data.note,
      ...(data.createdAt ? { createdAt: data.createdAt } : {}),
    },
  });
}

export const keptForOthers = (label: string, left: number) =>
  left > 0
    ? `Only ${left} ${label} can go in a car: the rest is kept for pre-orders and other orders`
    : `No ${label} to spare: what is in stock is kept for pre-orders and other orders`;

/** One batch into one car, inside the caller's transaction (and its shared-stock check). */
export async function sendStockTx(
  tx: Prisma.TransactionClient,
  data: {
    marketDayId: string;
    productId: string;
    batchId: string;
    quantitySent: number;
    userId: string;
    routeId?: string | null;
    crate?: 'ORDER' | 'EXTRA';
  },
) {
  const batch = await tx.batch.findFirst({
    where: { id: data.batchId, productId: data.productId },
    select: { id: true, expiryDate: true },
  });
  if (!batch) {
    throw new BadRequestException('Batch is invalid');
  }
  if (batch.expiryDate < new Date()) {
    throw new BadRequestException(
      'Expired batches cannot be sent to farmer market',
    );
  }
  const stop = await stopFor(tx, data.marketDayId, { routeId: data.routeId });
  // For the day report: what was in stock just before this left.
  const opening = await tx.batch.aggregate({
    where: { productId: data.productId, expiryDate: { gte: new Date() } },
    _sum: { currentQuantity: true },
  });
  const stockUpdate = await tx.batch.updateMany({
    where: {
      id: data.batchId,
      productId: data.productId,
      currentQuantity: { gte: data.quantitySent },
    },
    data: { currentQuantity: { decrement: data.quantitySent } },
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
      routeId: stop.routeId,
      crate: data.crate ?? 'EXTRA',
      openingQuantity: opening._sum.currentQuantity,
    },
  });
  await tx.stockMovement.create({
    data: {
      batchId: data.batchId,
      productId: data.productId,
      userId: data.userId,
      marketDayId: data.marketDayId,
      marketRouteId: stop.routeId,
      movementType: 'OUT',
      quantity: data.quantitySent,
      note: `Stock sent to farmer market. Market Day ID: ${data.marketDayId}`,
    },
  });
  return marketStock;
}

@Injectable()
export class FarmerMarketRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** TASK-27: a day starts with its cars and pickup points (one car and one point at least). */
  async createMarketDay(
    marketDate: Date,
    venue: string,
    points: { name: string; pickupTime?: string; car?: string }[] = [],
  ) {
    const stops = points.length ? points : [{ name: venue }];
    const cars = [
      ...new Set(stops.map((p) => ('car' in p && p.car) || 'Car 1')),
    ];
    return this.prisma.$transaction(async (tx) => {
      const day = await tx.marketDay.create({ data: { marketDate, venue } });
      const routes = new Map<string, string>();
      for (const [i, name] of cars.entries()) {
        const r = await tx.marketRoute.create({
          data: { marketDayId: day.id, name, sortOrder: i },
        });
        routes.set(name, r.id);
      }
      await tx.marketPickupPoint.createMany({
        data: stops.map((p, i) => ({
          marketDayId: day.id,
          routeId: routes.get(('car' in p && p.car) || 'Car 1')!,
          name: p.name,
          pickupTime: ('pickupTime' in p && p.pickupTime) || null,
          sortOrder: i,
        })),
      });
      return day;
    });
  }

  async findAllMarketDays() {
    return this.prisma.marketDay.findMany({
      orderBy: [{ marketDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        pickupPoints: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: { id: true, name: true, pickupTime: true, routeId: true },
        },
        _count: {
          select: {
            routes: true,
            orders: { where: { orderType: 'PRE_ORDER', status: 'OPEN' } },
          },
        },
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
    pickupPointId?: string;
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
    return this.prisma.$transaction((tx) =>
      // TASK-27: a pre-order holds stock from the one shared stock.
      withSharedStock(
        tx,
        new Map([[data.productId, data.quantity]]),
        async () => {
          // TASK-21 WP-C: keep the price the line was taken at.
          const price = await pricesOf(tx, [data.productId]);
          return tx.farmerMarketOrderItem.create({
            data: {
              orderId: data.orderId,
              productId: data.productId,
              quantity: data.quantity,
              unitPrice: price.get(data.productId) ?? null,
            },
          });
        },
      ),
    );
  }

  /**
   * Stock leaves for a market. TASK-27: it goes in one car and one crate, and units kept for
   * other pre-orders and orders cannot be taken.
   */
  async createMarketStock(data: {
    marketDayId: string;
    productId: string;
    batchId: string;
    quantitySent: number;
    userId: string;
    routeId?: string;
    crate?: 'ORDER' | 'EXTRA';
  }) {
    return this.prisma.$transaction((tx) =>
      withSharedStock(
        tx,
        new Map([[data.productId, data.quantitySent]]),
        () => sendStockTx(tx, data),
        keptForOthers,
      ),
    );
  }

  async createFarmerMarketMovement(data: {
    marketDayId: string;
    productId: string;
    batchId: string;
    movementType: FarmerMarketMovementType;
    quantity: number;
    userId: string;
    note?: string;
    routeId?: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const { routeId } = await stopFor(tx, data.marketDayId, {
        routeId: data.routeId,
      });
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
        routeId ?? undefined,
      );
      // TASK-27: a gift or sample never comes out of somebody's pre-order.
      if (routeId && ['GIFT', 'SAMPLE'].includes(data.movementType))
        await assertFreeToSell(tx, routeId, data.productId, data.quantity);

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
          marketRouteId: routeId,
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
   * One car's lines, soonest expiry first. forSale = what is left after the pre-orders still
   * waiting, which are kept from the soonest expiry (the same order handing over uses).
   */
  async getCarLines(marketDayId: string, routeId: string) {
    const [lines, waiting] = await Promise.all([
      marketDayLines(this.prisma, marketDayId, routeId),
      openPreOrders(this.prisma, { routeId }),
    ]);
    const batches = await this.prisma.batch.findMany({
      where: { id: { in: lines.map((l) => l.batchId) } },
      select: { id: true, expiryDate: true },
    });
    const expiry = new Map(batches.map((b) => [b.id, b.expiryDate.getTime()]));
    const kept = new Map(
      [...waiting].map(([k, q]) => [k.split('|')[1], q] as const),
    );
    return lines
      .sort((a, b) => expiry.get(a.batchId)! - expiry.get(b.batchId)!)
      .map((l) => {
        const left = Math.max(0, l.remaining);
        const keep = Math.min(left, kept.get(l.productId) ?? 0);
        kept.set(l.productId, (kept.get(l.productId) ?? 0) - keep);
        return { ...l, forSale: Math.round((left - keep) * 100) / 100 };
      });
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
    routeId?: string;
    pickupPointId?: string;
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
          routeId: data.routeId,
          pickupPointId: data.pickupPointId,
        });
        const routeId = order.routeId ?? undefined;
        if (routeId) {
          const route = await tx.marketRoute.findUniqueOrThrow({
            where: { id: routeId },
          });
          if (route.closedAt)
            throw new ConflictException(
              `${route.name} is closed. Choose another car, or open the day report.`,
            );
        }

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
            routeId,
          );
          if (routeId)
            await assertFreeToSell(tx, routeId, line.productId, line.quantity);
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
