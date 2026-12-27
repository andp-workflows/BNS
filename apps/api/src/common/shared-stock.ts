import { ConflictException } from '@nestjs/common';
import { OrderStatus, Prisma, PrismaClient } from '@prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * TASK-27: ONE shared stock for the website, orders and every market day.
 *
 * free = in stock (unexpired batches) − orders not packed yet − reserved for market pre-orders
 *
 * Stock already sent to a market left the batches, so it is not in `inStock`. A pre-order
 * reserves warehouse stock only for the part its own car does not already carry: with 10 in the
 * car and 10 pre-ordered there, nothing more is held back.
 */
export interface SharedStock {
  inStock: number;
  orders: number;
  reserved: number;
  free: number;
}

/** Serialises everything that takes shared stock, per product, until the transaction ends. */
export async function lockProducts(
  tx: Prisma.TransactionClient,
  productIds: string[],
) {
  for (const id of [...new Set(productIds)].sort()) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))::text AS locked`;
  }
}

/** Per car and product: open pre-orders, and what is still in the car. Key: `route|product`. */
export async function openPreOrders(
  db: Db,
  where: { productIds?: string[]; routeId?: string } = {},
) {
  const items = await db.farmerMarketOrderItem.findMany({
    where: {
      ...(where.productIds ? { productId: { in: where.productIds } } : {}),
      order: {
        orderType: 'PRE_ORDER',
        status: 'OPEN',
        marketDay: { status: { not: 'CLOSED' } },
        ...(where.routeId
          ? { routeId: where.routeId }
          : { OR: [{ routeId: null }, { route: { is: { closedAt: null } } }] }),
      },
    },
    select: {
      productId: true,
      quantity: true,
      order: { select: { routeId: true } },
    },
  });
  const out = new Map<string, number>();
  for (const i of items) {
    const k = `${i.order.routeId ?? ''}|${i.productId}`;
    out.set(k, round2((out.get(k) ?? 0) + Number(i.quantity)));
  }
  return out;
}

/** What is still in each car, per product. Key: `route|product`. */
export async function inCars(
  db: Db,
  routeIds: string[],
  productIds?: string[],
) {
  const out = new Map<string, number>();
  if (!routeIds.length) return out;
  const p = productIds ? { productId: { in: productIds } } : {};
  const [sent, sold, moved] = await Promise.all([
    db.marketStock.findMany({
      where: { routeId: { in: routeIds }, ...p },
      select: { routeId: true, productId: true, quantitySent: true },
    }),
    db.sale.findMany({
      where: {
        source: 'FARMER_MARKET',
        farmerMarketOrder: { routeId: { in: routeIds } },
        ...p,
      },
      select: {
        productId: true,
        quantity: true,
        farmerMarketOrder: { select: { routeId: true } },
      },
    }),
    db.stockMovement.findMany({
      where: {
        marketRouteId: { in: routeIds },
        movementType: { in: ['GIFT', 'SAMPLE', 'DAMAGE', 'RETURN'] },
        ...p,
      },
      select: { marketRouteId: true, productId: true, quantity: true },
    }),
  ]);
  const add = (route: string | null | undefined, product: string, q: number) =>
    out.set(
      `${route}|${product}`,
      round2((out.get(`${route}|${product}`) ?? 0) + q),
    );
  sent.forEach((s) => add(s.routeId, s.productId, Number(s.quantitySent)));
  sold.forEach((s) =>
    add(s.farmerMarketOrder?.routeId, s.productId, -Number(s.quantity)),
  );
  moved.forEach((m) => add(m.marketRouteId, m.productId, -Number(m.quantity)));
  return out;
}

export async function sharedStock(
  db: Db,
  productIds: string[],
): Promise<Map<string, SharedStock>> {
  const [stock, open, pre] = await Promise.all([
    db.batch.groupBy({
      by: ['productId'],
      where: { productId: { in: productIds }, expiryDate: { gte: new Date() } },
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
    openPreOrders(db, { productIds }),
  ]);
  const routes = [
    ...new Set([...pre.keys()].map((k) => k.split('|')[0]).filter(Boolean)),
  ];
  const cars = await inCars(db, routes, productIds);
  const reserved = new Map<string, number>();
  for (const [key, wanted] of pre) {
    const product = key.split('|')[1];
    const short = Math.max(0, wanted - Math.max(0, cars.get(key) ?? 0));
    reserved.set(product, round2((reserved.get(product) ?? 0) + short));
  }
  return new Map(
    productIds.map((id) => {
      const inStock = Number(
        stock.find((s) => s.productId === id)?._sum.currentQuantity ?? 0,
      );
      const orders = Number(
        open.find((o) => o.productId === id)?._sum.quantity ?? 0,
      );
      const r = reserved.get(id) ?? 0;
      return [
        id,
        { inStock, orders, reserved: r, free: round2(inStock - orders - r) },
      ];
    }),
  );
}

export const productLabel = (p: {
  productName: string;
  variantOrSize?: string | null;
}) => `${p.productName} ${p.variantOrSize ?? ''}`.trim();

/**
 * Run `change` and refuse it when it takes more than is free across all markets, orders and the
 * website. `wanted` is the quantity asked for per product (for "Only 2 … left").
 */
export async function withSharedStock<T>(
  tx: Prisma.TransactionClient,
  wanted: Map<string, number>,
  change: () => Promise<T>,
  say: (label: string, left: number) => string = (label, left) =>
    left > 0
      ? `Only ${left} ${label} left across all markets`
      : `${label} is sold out across all markets`,
): Promise<T> {
  const ids = [...wanted.keys()];
  await lockProducts(tx, ids);
  const before = await sharedStock(tx, ids);
  const result = await change();
  const after = await sharedStock(tx, ids);
  const over = ids
    .map((id) => {
      const b = before.get(id)!.free;
      const a = after.get(id)!.free;
      return { id, shortage: a < 0 && a < b ? round2(Math.min(b, 0) - a) : 0 };
    })
    .filter((o) => o.shortage > 0);
  if (over.length) {
    const names = await tx.product.findMany({
      where: { id: { in: over.map((o) => o.id) } },
      select: { id: true, productName: true, variantOrSize: true },
    });
    throw new ConflictException(
      over
        .map((o) =>
          say(
            productLabel(names.find((n) => n.id === o.id)!),
            Math.max(0, round2(wanted.get(o.id)! - o.shortage)),
          ),
        )
        .join('. ') + '.',
    );
  }
  return result;
}
