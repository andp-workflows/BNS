import { Prisma, PrismaClient } from '@prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;

export interface ProductTotal {
  productId: string;
  productName: string;
  variantOrSize: string;
  preOrdered: number;
  sent: number;
  extra: number;
  short: number;
}

const r2 = (n: number) => Number(n.toFixed(2));

/**
 * TASK-13 WP-B (D47, BRD 10.1, 10.4, 12.1.2): per product of one market day,
 * pre-ordered (PRE_ORDER items, cancelled orders left out), sent (market
 * stock), extra = max(sent − preOrdered, 0) and short = max(preOrdered − sent, 0).
 * Computed, not stored; no attempt to say which sold units were "extra".
 */
export async function marketProductTotals(db: Db, marketDayId: string) {
  const [pre, sent] = await Promise.all([
    db.farmerMarketOrderItem.groupBy({
      by: ['productId'],
      where: {
        order: {
          marketDayId,
          orderType: 'PRE_ORDER',
          status: { not: 'CANCELLED' },
        },
      },
      _sum: { quantity: true },
    }),
    db.marketStock.groupBy({
      by: ['productId'],
      where: { marketDayId },
      _sum: { quantitySent: true },
    }),
  ]);
  const ids = [...new Set([...pre, ...sent].map((x) => x.productId))];
  const products = await db.product.findMany({
    where: { id: { in: ids } },
    select: { id: true, productName: true, variantOrSize: true },
  });
  const rows: ProductTotal[] = products
    .map((p) => {
      const preOrdered = Number(
        pre.find((x) => x.productId === p.id)?._sum.quantity ?? 0,
      );
      const s = Number(
        sent.find((x) => x.productId === p.id)?._sum.quantitySent ?? 0,
      );
      return {
        productId: p.id,
        productName: p.productName,
        variantOrSize: p.variantOrSize,
        preOrdered: r2(preOrdered),
        sent: r2(s),
        extra: r2(Math.max(s - preOrdered, 0)),
        short: r2(Math.max(preOrdered - s, 0)),
      };
    })
    .sort(
      (a, b) =>
        a.productName.localeCompare(b.productName) ||
        a.variantOrSize.localeCompare(b.variantOrSize),
    );
  const sum = (k: 'preOrdered' | 'sent' | 'extra' | 'short') =>
    r2(rows.reduce((n, r) => n + r[k], 0));
  return {
    marketDayId,
    rows,
    totals: {
      preOrdered: sum('preOrdered'),
      sent: sum('sent'),
      extra: sum('extra'),
      short: sum('short'),
    },
  };
}
