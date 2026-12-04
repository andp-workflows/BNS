import { PrismaClient } from '@prisma/client';

import { dateRange } from '../common/date-range';
import { marketDayLines } from '../farmer-market/market-stock';
import { loadDues, money } from '../payment/dues';
import { activitySummary } from './activity-summary';

/**
 * TASK-13 WP-C: the BRD §15 Owner reports, read-only, from existing records.
 * One source per figure; operational only (no accounting). IST calendar days
 * through common/date-range.ts.
 */
type Db = PrismaClient;

/** Same window the Stock page and dashboard use for "expiring soon". */
export const EXPIRING_SOON_DAYS = 30;
/** Default low-stock threshold per batch (D48); WP-D makes it a setting. */
export const DEFAULT_LOW_STOCK = 10;

const n = (v: unknown) => Number(v ?? 0);
/** TASK-21 WP-C: a sale is valued at its stored unit price; today's product price only for a row that has none. */
export const salePrice = (s: {
  unitPrice?: unknown;
  product?: { sellingPrice?: unknown } | null;
}) => n(s.unitPrice ?? s.product?.sellingPrice);
const PRICE_SELECT = {
  unitPrice: true,
  product: { select: { sellingPrice: true } },
} as const;
const a = (v: unknown) => (v ?? {}) as Record<string, unknown>;
const DAY_MS = 864e5;

// ---------------------------------------------------------------- daily

const PAYMENT_MODES = ['CASH', 'UPI', 'HDFC'] as const;

export async function dailySummary(db: Db, date: string) {
  const day = dateRange(date, date)!;
  const [orders, statusAudit, packAudit, paymentAudit, marketTx, movements] =
    await Promise.all([
      db.order.findMany({
        where: { createdAt: day },
        select: {
          orderType: true,
          items: { select: { quantity: true, unitPrice: true } },
        },
      }),
      db.auditLog.findMany({
        where: { action: 'order.status', createdAt: day },
        select: { entityId: true, after: true },
      }),
      db.auditLog.findMany({
        where: { action: 'packaging.packed', createdAt: day },
        select: { after: true },
      }),
      db.auditLog.findMany({
        where: {
          action: { in: ['payment.create', 'payment.update'] },
          createdAt: day,
        },
        select: { entityId: true },
      }),
      db.salePaymentTransaction.findMany({
        where: { createdAt: day },
        select: { amount: true, mode: true },
      }),
      db.stockMovement.findMany({
        where: { createdAt: day },
        select: {
          id: true,
          movementType: true,
          quantity: true,
          marketDayId: true,
        },
      }),
    ]);

  const created = {
    DIRECT: { count: 0, value: 0 },
    WEBSITE: { count: 0, value: 0 },
  };
  for (const o of orders) {
    const t = created[o.orderType];
    t.count += 1;
    t.value = money(
      t.value + o.items.reduce((s, i) => s + n(i.quantity) * n(i.unitPrice), 0),
    );
  }
  const reached = (status: string) =>
    new Set(
      statusAudit
        .filter((x) => a(x.after).status === status)
        .map((x) => x.entityId),
    ).size;

  // Order payments: TASK-08 keeps the running total on Payment.amount and every
  // change in the audit log, so the day's money = the sum of the deltas.
  const collected = Object.fromEntries(
    PAYMENT_MODES.map((m) => [m, { orders: 0, market: 0 }]),
  ) as Record<
    (typeof PAYMENT_MODES)[number],
    { orders: number; market: number }
  >;
  // The audit keeps only changed fields, so replay each payment's whole history
  // in order to know its mode and amount at every step; count the day's steps.
  const paymentIds = [...new Set(paymentAudit.map((p) => p.entityId))];
  const [history, current] = await Promise.all([
    db.auditLog.findMany({
      where: {
        entityType: 'Payment',
        entityId: { in: paymentIds },
        action: { in: ['payment.create', 'payment.update'] },
      },
      orderBy: { createdAt: 'asc' },
      select: { entityId: true, before: true, after: true, createdAt: true },
    }),
    db.payment.findMany({
      where: { id: { in: paymentIds } },
      select: { id: true, mode: true },
    }),
  ]);
  const state = new Map<string, { mode: string; amount: number }>();
  for (const h of history) {
    const prev = state.get(h.entityId) ?? {
      // legacy payment created before the audit existed: assume its mode now
      mode: current.find((c) => c.id === h.entityId)?.mode ?? 'PENDING',
      amount: n(a(h.before).amount),
    };
    const next = {
      mode:
        typeof a(h.after).mode === 'string'
          ? (a(h.after).mode as string)
          : prev.mode,
      amount:
        a(h.after).amount === undefined ? prev.amount : n(a(h.after).amount),
    };
    state.set(h.entityId, next);
    if (h.createdAt < day.gte! || h.createdAt >= day.lt!) continue;
    const mode = next.mode as (typeof PAYMENT_MODES)[number];
    if (!collected[mode]) continue; // PENDING mode carries no money
    collected[mode].orders = money(
      collected[mode].orders + next.amount - prev.amount,
    );
  }
  for (const t of marketTx) {
    const mode = t.mode as (typeof PAYMENT_MODES)[number];
    if (collected[mode])
      collected[mode].market = money(collected[mode].market + n(t.amount));
  }

  // Market days on this date.
  const marketDays = await db.marketDay.findMany({
    where: { marketDate: day },
    select: { id: true, venue: true, status: true },
    orderBy: { venue: 'asc' },
  });
  const markets: {
    marketDayId: string;
    venue: string;
    status: string;
    soldUnits: number;
    soldValue: number;
    pendingCreated: number;
    pendingNow: number;
    gift: number;
    sample: number;
    damage: number;
    returned: number;
    unaccountedLines: number;
  }[] = [];
  for (const m of marketDays) {
    const [sales, moves, lines] = await Promise.all([
      db.sale.findMany({
        where: {
          source: 'FARMER_MARKET',
          farmerMarketOrder: { marketDayId: m.id },
        },
        select: {
          id: true,
          quantity: true,
          pendingAmount: true,
          ...PRICE_SELECT,
        },
      }),
      db.stockMovement.groupBy({
        by: ['movementType'],
        where: { marketDayId: m.id },
        _sum: { quantity: true },
      }),
      marketDayLines(db, m.id),
    ]);
    // "Pending ₹ created" = still pending now + what was collected later on
    // those sales (each collection is audited as sale.payment with `received`).
    const collections = await db.auditLog.findMany({
      where: {
        action: 'sale.payment',
        entityId: { in: sales.map((x) => x.id) },
      },
      select: { after: true },
    });
    const pendingNow = money(sales.reduce((s, x) => s + n(x.pendingAmount), 0));
    const collectedLater = money(
      collections.reduce((s, x) => s + n(a(x.after).received), 0),
    );
    const mv = (t: string) =>
      n(moves.find((x) => x.movementType === t)?._sum.quantity);
    markets.push({
      marketDayId: m.id,
      venue: m.venue,
      status: m.status,
      soldUnits: sales.reduce((s, x) => s + n(x.quantity), 0),
      soldValue: money(
        sales.reduce((s, x) => s + n(x.quantity) * salePrice(x), 0),
      ),
      pendingCreated: money(pendingNow + collectedLater),
      pendingNow,
      gift: mv('GIFT'),
      sample: mv('SAMPLE'),
      damage: mv('DAMAGE'),
      returned: mv('RETURN'),
      unaccountedLines: lines.filter((l) => l.unaccounted).length,
    });
  }

  // Stock: units packed into stock (the activity summary's PACKING units, so
  // the same rule), out for orders (packing sales), damage / gift / sample.
  const activity = await activitySummary(db, { from: date, to: date });
  const orderSales = await db.sale.findMany({
    where: {
      orderId: { not: null },
      stockMovementId: { in: movements.map((m) => m.id) },
    },
    select: { quantity: true },
  });
  const loose = (t: string) =>
    movements
      .filter((m) => m.movementType === t && !m.marketDayId)
      .reduce((s, m) => s + n(m.quantity), 0);

  const dues = await loadDues(db);
  return {
    date,
    orders: {
      created: created,
      packed: {
        count: packAudit.length,
        units: packAudit.reduce((s, x) => s + n(a(x.after).units), 0),
      },
      dispatched: reached('DISPATCHED'),
      delivered: reached('DELIVERED'),
      cancelled: reached('CANCELLED'),
    },
    collected: {
      byMode: collected,
      ordersTotal: money(
        PAYMENT_MODES.reduce((s, m) => s + collected[m].orders, 0),
      ),
      marketTotal: money(
        PAYMENT_MODES.reduce((s, m) => s + collected[m].market, 0),
      ),
      note: 'Order payments = changes to the amount collected that day (payment history). Market = market payments recorded that day (walk-ins paid at the stall and collections of pending market sales).',
    },
    markets,
    stock: {
      packedIntoStock: activity.totals.unitsPacked,
      outForOrders: orderSales.reduce((s, x) => s + n(x.quantity), 0),
      damage: loose('DAMAGE'),
      gift: loose('GIFT'),
      sample: loose('SAMPLE'),
    },
    openDuesNow: dues.totalDue,
  };
}

// ---------------------------------------------------------- stock attention

export async function stockAttention(db: Db, lowThreshold = DEFAULT_LOW_STOCK) {
  const now = Date.now();
  const soon = new Date(now + EXPIRING_SOON_DAYS * DAY_MS);
  const batches = await db.batch.findMany({
    select: {
      id: true,
      batchNumber: true,
      expiryDate: true,
      currentQuantity: true,
      product: {
        select: {
          id: true,
          sku: true,
          productName: true,
          variantOrSize: true,
          isActive: true,
        },
      },
    },
    orderBy: [{ expiryDate: 'asc' }, { batchNumber: 'asc' }],
  });
  const row = (b: (typeof batches)[number]) => ({
    batchId: b.id,
    batchNumber: b.batchNumber,
    productId: b.product.id,
    product: `${b.product.productName} ${b.product.variantOrSize}`,
    expiryDate: b.expiryDate,
    currentQuantity: n(b.currentQuantity),
  });
  const qty = (b: (typeof batches)[number]) => n(b.currentQuantity);
  const expired = batches
    .filter((b) => qty(b) > 0 && b.expiryDate.getTime() < now)
    .map(row);
  const expiringSoon = batches
    .filter(
      (b) =>
        qty(b) > 0 && b.expiryDate.getTime() >= now && b.expiryDate <= soon,
    )
    .map(row);
  const low = batches
    .filter(
      (b) =>
        qty(b) > 0 && qty(b) <= lowThreshold && b.expiryDate.getTime() >= now,
    )
    .map(row);
  const products = await db.product.findMany({
    where: { isActive: true },
    select: { id: true, sku: true, productName: true, variantOrSize: true },
    orderBy: [{ productName: 'asc' }, { variantOrSize: 'asc' }],
  });
  const saleable = new Map<string, number>();
  for (const b of batches)
    if (b.expiryDate.getTime() >= now)
      saleable.set(b.product.id, (saleable.get(b.product.id) ?? 0) + qty(b));
  const outOfStock = products
    .filter((p) => (saleable.get(p.id) ?? 0) <= 0)
    .map((p) => ({
      productId: p.id,
      sku: p.sku,
      product: `${p.productName} ${p.variantOrSize}`,
    }));
  return {
    expiringSoonDays: EXPIRING_SOON_DAYS,
    lowThreshold,
    expired,
    expiringSoon,
    low,
    outOfStock,
  };
}

// ---------------------------------------------------------- sales by product

export async function salesByProduct(db: Db, from?: string, to?: string) {
  const createdAt = dateRange(from, to);
  const [sales, moves, items] = await Promise.all([
    db.sale.findMany({
      where: {
        ...(createdAt ? { createdAt } : {}),
        OR: [{ orderId: null }, { order: { status: { not: 'CANCELLED' } } }],
      },
      select: {
        productId: true,
        source: true,
        quantity: true,
        orderId: true,
        paymentStatus: true,
        ...PRICE_SELECT,
      },
    }),
    db.stockMovement.groupBy({
      by: ['productId', 'movementType'],
      where: {
        movementType: { in: ['GIFT', 'SAMPLE'] },
        ...(createdAt ? { createdAt } : {}),
      },
      _sum: { quantity: true },
    }),
    db.orderItem.findMany({
      where: { order: { status: { not: 'CANCELLED' } } },
      select: { orderId: true, productId: true, unitPrice: true },
    }),
  ]);
  const price = new Map(
    items.map((i) => [`${i.orderId}|${i.productId}`, n(i.unitPrice)]),
  );
  const rows = new Map<
    string,
    {
      direct: number;
      website: number;
      market: number;
      marketPending: number;
      gift: number;
      sample: number;
      orderValue: number;
      marketValue: number;
    }
  >();
  const get = (id: string) => {
    let r = rows.get(id);
    if (!r)
      rows.set(
        id,
        (r = {
          direct: 0,
          website: 0,
          market: 0,
          marketPending: 0,
          gift: 0,
          sample: 0,
          orderValue: 0,
          marketValue: 0,
        }),
      );
    return r;
  };
  for (const s of sales) {
    const r = get(s.productId);
    const q = n(s.quantity);
    if (s.source === 'DIRECT') r.direct += q;
    else if (s.source === 'WEBSITE') r.website += q;
    else {
      r.market += q;
      if (s.paymentStatus === 'PENDING') r.marketPending += q;
      r.marketValue = money(r.marketValue + q * salePrice(s));
    }
    if (s.orderId)
      r.orderValue = money(
        r.orderValue + q * (price.get(`${s.orderId}|${s.productId}`) ?? 0),
      );
  }
  for (const m of moves) {
    const r = get(m.productId);
    if (m.movementType === 'GIFT') r.gift += n(m._sum.quantity);
    else r.sample += n(m._sum.quantity);
  }
  const products = await db.product.findMany({
    where: { id: { in: [...rows.keys()] } },
    select: { id: true, sku: true, productName: true, variantOrSize: true },
  });
  return {
    from: from ?? null,
    to: to ?? null,
    note: 'Order value from the order prices; market value from the price stored on each market sale (TASK-21; older lines carry the price at migration time, D90). Orders count from packing; cancelled orders are left out.',
    rows: products
      .map((p) => ({
        productId: p.id,
        sku: p.sku,
        product: `${p.productName} ${p.variantOrSize}`,
        ...rows.get(p.id)!,
        totalUnits: (() => {
          const r = rows.get(p.id)!;
          return r.direct + r.website + r.market;
        })(),
      }))
      .sort((x, y) => x.product.localeCompare(y.product)),
  };
}

// ---------------------------------------------------- customer order history

export async function customerHistory(db: Db, from?: string, to?: string) {
  const createdAt = dateRange(from, to);
  const [orders, fmSales, moves, dues, customers] = await Promise.all([
    db.order.findMany({
      where: {
        status: { not: 'CANCELLED' },
        ...(createdAt ? { createdAt } : {}),
      },
      select: {
        customerId: true,
        createdAt: true,
        items: { select: { quantity: true, unitPrice: true } },
        payment: { select: { mode: true, amount: true } },
      },
    }),
    db.sale.findMany({
      where: {
        source: 'FARMER_MARKET',
        farmerMarketOrder: { customerId: { not: null } },
        ...(createdAt ? { createdAt } : {}),
      },
      select: {
        quantity: true,
        createdAt: true,
        farmerMarketOrder: { select: { customerId: true } },
        ...PRICE_SELECT,
      },
    }),
    db.stockMovement.findMany({
      where: {
        customerId: { not: null },
        movementType: { in: ['GIFT', 'SAMPLE'] },
        ...(createdAt ? { createdAt } : {}),
      },
      select: {
        customerId: true,
        movementType: true,
        quantity: true,
        createdAt: true,
      },
    }),
    loadDues(db),
    db.customer.findMany({
      where: { mergedIntoId: null },
      select: { id: true, customerName: true, phone: true },
    }),
  ]);
  type Row = {
    orders: number;
    orderValue: number;
    collected: number;
    due: number;
    marketUnits: number;
    marketValue: number;
    marketDue: number;
    gifts: number;
    samples: number;
    last: Date | null;
  };
  const rows = new Map<string, Row>();
  const get = (id: string) => {
    let r = rows.get(id);
    if (!r)
      rows.set(
        id,
        (r = {
          orders: 0,
          orderValue: 0,
          collected: 0,
          due: 0,
          marketUnits: 0,
          marketValue: 0,
          marketDue: 0,
          gifts: 0,
          samples: 0,
          last: null,
        }),
      );
    return r;
  };
  const touch = (r: Row, d: Date) => {
    if (!r.last || d > r.last) r.last = d;
  };
  for (const o of orders) {
    const r = get(o.customerId);
    r.orders += 1;
    r.orderValue = money(
      r.orderValue +
        o.items.reduce((s, i) => s + n(i.quantity) * n(i.unitPrice), 0),
    );
    r.collected = money(
      r.collected +
        (o.payment && o.payment.mode !== 'PENDING' ? n(o.payment.amount) : 0),
    );
    touch(r, o.createdAt);
  }
  for (const s of fmSales) {
    const r = get(s.farmerMarketOrder!.customerId!);
    r.marketUnits += n(s.quantity);
    r.marketValue = money(r.marketValue + n(s.quantity) * salePrice(s));
    touch(r, s.createdAt);
  }
  for (const m of moves) {
    const r = get(m.customerId!);
    if (m.movementType === 'GIFT') r.gifts += n(m.quantity);
    else r.samples += n(m.quantity);
    touch(r, m.createdAt);
  }
  // Dues "as of now" from the one dues rule (payment/dues.ts).
  for (const d of dues.rows) {
    if (!d.customerId) continue;
    const r = get(d.customerId);
    if (d.type === 'MARKET') r.marketDue = money(r.marketDue + d.due);
    r.due = money(r.due + d.due);
  }
  const byId = new Map(customers.map((c) => [c.id, c]));
  return {
    from: from ?? null,
    to: to ?? null,
    note: 'Orders, market purchases, gifts and samples in the period; due and pending market due are as of now (payment/dues.ts).',
    rows: [...rows.entries()]
      .filter(([id]) => byId.has(id))
      .map(([id, r]) => ({
        customerId: id,
        customerName: byId.get(id)!.customerName,
        phone: byId.get(id)!.phone,
        orders: r.orders,
        orderValue: r.orderValue,
        collected: r.collected,
        due: r.due,
        marketUnits: r.marketUnits,
        marketValue: r.marketValue,
        marketDue: r.marketDue,
        gifts: r.gifts,
        samples: r.samples,
        lastActivity: r.last,
      }))
      .sort((x, y) => x.customerName.localeCompare(y.customerName)),
  };
}

// -------------------------------------------------------- all-sources orders

export async function ordersAllSources(db: Db) {
  const [orders, pre] = await Promise.all([
    db.order.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        orderType: true,
        status: true,
        createdAt: true,
        customer: { select: { customerName: true, phone: true } },
        items: {
          select: {
            quantity: true,
            product: { select: { productName: true, variantOrSize: true } },
          },
        },
      },
    }),
    db.farmerMarketOrder.findMany({
      where: { orderType: 'PRE_ORDER' },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        customerName: true,
        customerPhone: true,
        marketDay: { select: { marketDate: true, venue: true } },
        items: {
          select: {
            quantity: true,
            product: { select: { productName: true, variantOrSize: true } },
          },
        },
      },
    }),
  ]);
  const ist = (d: Date) =>
    new Date(d.getTime() + 5.5 * 36e5).toISOString().slice(0, 10);
  return [
    ...orders.flatMap((o) =>
      o.items.map((i) => ({
        Source: o.orderType,
        'Order ID': o.id,
        Date: ist(o.createdAt),
        'Market Venue': '',
        Customer: o.customer?.customerName ?? '',
        Phone: o.customer?.phone ?? '',
        Product: i.product.productName,
        'Variant / Size': i.product.variantOrSize,
        Quantity: n(i.quantity),
        Status: o.status,
      })),
    ),
    ...pre.flatMap((o) =>
      o.items.map((i) => ({
        Source: 'MARKET_PRE_ORDER',
        'Order ID': o.id,
        Date: o.marketDay.marketDate.toISOString().slice(0, 10),
        'Market Venue': o.marketDay.venue,
        Customer: o.customerName ?? '',
        Phone: o.customerPhone ?? '',
        Product: i.product.productName,
        'Variant / Size': i.product.variantOrSize,
        Quantity: n(i.quantity),
        Status: o.status,
      })),
    ),
  ];
}
