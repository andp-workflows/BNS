import { BadRequestException } from '@nestjs/common';
import { Prisma, PrismaClient, StockMovementType } from '@prisma/client';

import { inCars, openPreOrders, productLabel } from '../common/shared-stock';

type Db = Prisma.TransactionClient | PrismaClient;

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Does this stock movement change the lot's stock?
 * Market-day GIFT / SAMPLE / DAMAGE classify stock that already left the lot with
 * the market transfer OUT, so they must not count against the lot a second time.
 * (A market RETURN does add back to the lot.)
 */
export function countsAgainstLot(movement: {
  movementType: string;
  marketDayId: string | null;
}): boolean {
  if (!movement.marketDayId) return true;
  return !['GIFT', 'SAMPLE', 'DAMAGE'].includes(movement.movementType);
}

export interface MarketBreakdown {
  sent: number;
  sold: number;
  /** part of `sold` whose payment is still pending (informational) */
  pending: number;
  gift: number;
  sample: number;
  damage: number;
  returned: number;
  remaining: number;
}

/**
 * Stock of one product batch at one market day:
 * remaining = sent − sold (FARMER_MARKET sales of that day) − gift − sample − damage − returned.
 */
export async function marketBreakdown(
  db: Db,
  marketDayId: string,
  productId: string,
  batchId: string,
  routeId?: string,
): Promise<MarketBreakdown> {
  const where = { productId, batchId };
  const [sent, sold, pending, moves] = await Promise.all([
    db.marketStock.aggregate({
      where: { marketDayId, ...where, ...(routeId ? { routeId } : {}) },
      _sum: { quantitySent: true },
    }),
    db.sale.aggregate({
      where: {
        source: 'FARMER_MARKET',
        ...where,
        farmerMarketOrder: { marketDayId, ...(routeId ? { routeId } : {}) },
      },
      _sum: { quantity: true },
    }),
    db.sale.aggregate({
      where: {
        source: 'FARMER_MARKET',
        paymentStatus: 'PENDING',
        ...where,
        farmerMarketOrder: { marketDayId, ...(routeId ? { routeId } : {}) },
      },
      _sum: { quantity: true },
    }),
    db.stockMovement.groupBy({
      by: ['movementType'],
      where: {
        marketDayId,
        ...where,
        ...(routeId ? { marketRouteId: routeId } : {}),
        movementType: { in: ['GIFT', 'SAMPLE', 'DAMAGE', 'RETURN'] },
      },
      _sum: { quantity: true },
    }),
  ]);
  const moved = (type: StockMovementType) =>
    Number(moves.find((m) => m.movementType === type)?._sum.quantity ?? 0);

  const b = {
    sent: Number(sent._sum.quantitySent ?? 0),
    sold: Number(sold._sum.quantity ?? 0),
    pending: Number(pending._sum.quantity ?? 0),
    gift: moved('GIFT'),
    sample: moved('SAMPLE'),
    damage: moved('DAMAGE'),
    returned: moved('RETURN'),
  };
  return {
    ...b,
    remaining: round2(
      b.sent - b.sold - b.gift - b.sample - b.damage - b.returned,
    ),
  };
}

/**
 * F4: never exceed the stock sent. Locks the market-stock rows of this product
 * batch (SELECT … FOR UPDATE) so two parallel sales cannot both pass, then checks.
 * Must run inside the same transaction as the write.
 */
export async function assertMarketAvailable(
  tx: Prisma.TransactionClient,
  marketDayId: string,
  productId: string,
  batchId: string,
  quantity: number,
  routeId?: string,
): Promise<MarketBreakdown> {
  await tx.$queryRaw`
    SELECT id FROM "public"."market_stocks"
    WHERE "marketDayId" = ${marketDayId} AND "productId" = ${productId} AND "batchId" = ${batchId}
    FOR UPDATE`;
  const b = await marketBreakdown(tx, marketDayId, productId, batchId, routeId);
  if (quantity > b.remaining) {
    const [product, batch] = await Promise.all([
      tx.product.findUnique({
        where: { id: productId },
        select: { productName: true, variantOrSize: true },
      }),
      tx.batch.findUnique({
        where: { id: batchId },
        select: { batchNumber: true },
      }),
    ]);
    throw new BadRequestException(
      `Only ${Math.max(0, b.remaining)} left at this market for ${product?.productName ?? 'product'} ${product?.variantOrSize ?? ''} batch ${batch?.batchNumber ?? batchId}`.replace(
        /\s+/g,
        ' ',
      ),
    );
  }
  return b;
}

/**
 * TASK-27: a walk-in sale, gift or sample comes from the car's extra crate, never from what is
 * kept for the pre-orders that car still has to hand over. Call after assertMarketAvailable
 * (it holds the row locks).
 */
export async function assertFreeToSell(
  tx: Prisma.TransactionClient,
  routeId: string,
  productId: string,
  quantity: number,
) {
  const key = `${routeId}|${productId}`;
  const cars = await inCars(tx, [routeId], [productId]);
  const kept = (
    await openPreOrders(tx, { routeId, productIds: [productId] })
  ).get(key);
  const left = Math.max(0, round2((cars.get(key) ?? 0) - (kept ?? 0)));
  if (!kept || quantity <= left) return;
  const [product, route] = await Promise.all([
    tx.product.findUniqueOrThrow({ where: { id: productId } }),
    tx.marketRoute.findUniqueOrThrow({ where: { id: routeId } }),
  ]);
  throw new BadRequestException(
    `Only ${left} ${productLabel(product)} left to sell in ${route.name}: ${kept} ${kept === 1 ? 'is' : 'are'} kept for pre-orders.`,
  );
}

export interface MarketLine extends MarketBreakdown {
  productId: string;
  productName: string;
  variantOrSize: string;
  batchId: string;
  batchNumber: string;
  /** F7: any remaining ≠ 0 is unaccounted stock */
  unaccounted: boolean;
}

/** Every product batch sent to this market day (or in one car), with its breakdown. */
export async function marketDayLines(
  db: Db,
  marketDayId: string,
  routeId?: string,
): Promise<MarketLine[]> {
  const [stocks, sales, moves] = await Promise.all([
    db.marketStock.findMany({
      where: { marketDayId, ...(routeId ? { routeId } : {}) },
      include: {
        product: { select: { productName: true, variantOrSize: true } },
        batch: { select: { batchNumber: true } },
      },
      orderBy: { createdAt: 'asc' },
    }),
    db.sale.findMany({
      where: {
        source: 'FARMER_MARKET',
        farmerMarketOrder: { marketDayId, ...(routeId ? { routeId } : {}) },
      },
      select: {
        productId: true,
        batchId: true,
        quantity: true,
        paymentStatus: true,
      },
    }),
    db.stockMovement.findMany({
      where: {
        marketDayId,
        ...(routeId ? { marketRouteId: routeId } : {}),
        movementType: { in: ['GIFT', 'SAMPLE', 'DAMAGE', 'RETURN'] },
      },
      select: {
        productId: true,
        batchId: true,
        quantity: true,
        movementType: true,
      },
    }),
  ]);
  const lines = new Map<string, MarketLine>();
  for (const s of stocks) {
    const key = `${s.productId}|${s.batchId}`;
    const line = lines.get(key) ?? {
      productId: s.productId,
      productName: s.product.productName,
      variantOrSize: s.product.variantOrSize,
      batchId: s.batchId,
      batchNumber: s.batch.batchNumber,
      sent: 0,
      sold: 0,
      pending: 0,
      gift: 0,
      sample: 0,
      damage: 0,
      returned: 0,
      remaining: 0,
      unaccounted: false,
    };
    line.sent = round2(line.sent + Number(s.quantitySent));
    lines.set(key, line);
  }
  for (const s of sales) {
    const line = lines.get(`${s.productId}|${s.batchId}`);
    if (!line) continue;
    line.sold = round2(line.sold + Number(s.quantity));
    if (s.paymentStatus === 'PENDING')
      line.pending = round2(line.pending + Number(s.quantity));
  }
  const field = {
    GIFT: 'gift',
    SAMPLE: 'sample',
    DAMAGE: 'damage',
    RETURN: 'returned',
  } as const;
  for (const m of moves) {
    const line = lines.get(`${m.productId}|${m.batchId}`);
    if (!line) continue;
    const f = field[m.movementType as keyof typeof field];
    line[f] = round2(line[f] + Number(m.quantity));
  }
  return [...lines.values()].map((l) => {
    const remaining = round2(
      l.sent - l.sold - l.gift - l.sample - l.damage - l.returned,
    );
    return { ...l, remaining, unaccounted: remaining !== 0 };
  });
}
