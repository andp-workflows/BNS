import { BadRequestException } from '@nestjs/common';
import { Prisma, PrismaClient, StockMovementType } from '@prisma/client';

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
): Promise<MarketBreakdown> {
  const where = { productId, batchId };
  const [sent, sold, pending, moves] = await Promise.all([
    db.marketStock.aggregate({
      where: { marketDayId, ...where },
      _sum: { quantitySent: true },
    }),
    db.sale.aggregate({
      where: {
        source: 'FARMER_MARKET',
        ...where,
        farmerMarketOrder: { marketDayId },
      },
      _sum: { quantity: true },
    }),
    db.sale.aggregate({
      where: {
        source: 'FARMER_MARKET',
        paymentStatus: 'PENDING',
        ...where,
        farmerMarketOrder: { marketDayId },
      },
      _sum: { quantity: true },
    }),
    db.stockMovement.groupBy({
      by: ['movementType'],
      where: {
        marketDayId,
        ...where,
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
): Promise<MarketBreakdown> {
  await tx.$queryRaw`
    SELECT id FROM "public"."market_stocks"
    WHERE "marketDayId" = ${marketDayId} AND "productId" = ${productId} AND "batchId" = ${batchId}
    FOR UPDATE`;
  const b = await marketBreakdown(tx, marketDayId, productId, batchId);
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

export interface MarketLine extends MarketBreakdown {
  productId: string;
  productName: string;
  variantOrSize: string;
  batchId: string;
  batchNumber: string;
  /** F7: any remaining ≠ 0 is unaccounted stock */
  unaccounted: boolean;
}

/** Every product batch sent to this market day, with its breakdown. */
export async function marketDayLines(
  db: Db,
  marketDayId: string,
): Promise<MarketLine[]> {
  const stocks = await db.marketStock.findMany({
    where: { marketDayId },
    include: {
      product: { select: { productName: true, variantOrSize: true } },
      batch: { select: { batchNumber: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  const seen = new Map<string, (typeof stocks)[number]>();
  stocks.forEach((s) => {
    const key = `${s.productId}|${s.batchId}`;
    if (!seen.has(key)) seen.set(key, s);
  });
  const lines: MarketLine[] = [];
  for (const s of seen.values()) {
    const b = await marketBreakdown(db, marketDayId, s.productId, s.batchId);
    lines.push({
      productId: s.productId,
      productName: s.product.productName,
      variantOrSize: s.product.variantOrSize,
      batchId: s.batchId,
      batchNumber: s.batch.batchNumber,
      ...b,
      unaccounted: b.remaining !== 0,
    });
  }
  return lines;
}
