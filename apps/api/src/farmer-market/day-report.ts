import { Prisma, PrismaClient } from '@prisma/client';

import { productLabel } from '../common/shared-stock';

type Db = Prisma.TransactionClient | PrismaClient;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** TASK-27: the money of a car, a pickup point or the whole day. */
export interface MoneySplit {
  cash: number;
  upi: number;
  card: number;
  other: number;
  /** Customer said they paid by UPI, but the money isn't confirmed yet. */
  upiPending: number;
  payLater: number;
  received: number;
  total: number;
}

export interface ReportRow {
  productId: string;
  product: string;
  opening: number | null;
  sentOrders: number;
  sentExtra: number;
  sent: number;
  handedOver: number;
  walkIn: number;
  gift: number;
  sample: number;
  damage: number;
  returned: number;
  difference: number;
}

const NUMS = [
  'sentOrders',
  'sentExtra',
  'sent',
  'handedOver',
  'walkIn',
  'gift',
  'sample',
  'damage',
  'returned',
  'difference',
] as const;

export interface ReportSection {
  id: string | null;
  name: string;
  car?: string;
  closed?: boolean;
  note?: string | null;
  rows: ReportRow[];
  totals: Record<(typeof NUMS)[number], number>;
  money: MoneySplit;
  preOrders: { total: number; handedOver: number; uncollected: number };
}

/**
 * The tally of one market day, from the same stock rows, movements, sales and payments as every
 * other report: per car, per pickup point and combined. sent = orders + extra;
 * difference = sent − handed over − walk-in − gifts − samples − damage − returned.
 */
export async function marketDayReport(db: Db, marketDayId: string) {
  const [day, stocks, sales, moves, orders] = await Promise.all([
    db.marketDay.findUniqueOrThrow({
      where: { id: marketDayId },
      include: {
        routes: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
        pickupPoints: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
      },
    }),
    db.marketStock.findMany({
      where: { marketDayId },
      orderBy: { createdAt: 'asc' },
    }),
    db.sale.findMany({
      where: { source: 'FARMER_MARKET', farmerMarketOrder: { marketDayId } },
      include: {
        paymentTransactions: true,
        farmerMarketOrder: {
          select: { orderType: true, routeId: true, pickupPointId: true },
        },
      },
    }),
    db.stockMovement.findMany({
      where: {
        marketDayId,
        movementType: { in: ['GIFT', 'SAMPLE', 'DAMAGE', 'RETURN'] },
      },
    }),
    db.farmerMarketOrder.findMany({
      where: { marketDayId, orderType: 'PRE_ORDER' },
      select: {
        routeId: true,
        pickupPointId: true,
        status: true,
        cancelReason: true,
      },
    }),
  ]);
  const ids = [
    ...new Set([...stocks, ...sales, ...moves].map((x) => x.productId)),
  ];
  const products = new Map(
    (
      await db.product.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          productName: true,
          variantOrSize: true,
          sellingPrice: true,
        },
      })
    ).map((p) => [p.id, p]),
  );

  const build = (
    head: Pick<ReportSection, 'id' | 'name' | 'car' | 'closed' | 'note'>,
    keep: (x: {
      routeId: string | null;
      pickupPointId?: string | null;
    }) => boolean,
    opening = false,
  ): ReportSection => {
    const rows = new Map<string, ReportRow>();
    const row = (productId: string) => {
      const found = rows.get(productId) ?? {
        productId,
        product: productLabel(products.get(productId)!),
        opening: null,
        sentOrders: 0,
        sentExtra: 0,
        sent: 0,
        handedOver: 0,
        walkIn: 0,
        gift: 0,
        sample: 0,
        damage: 0,
        returned: 0,
        difference: 0,
      };
      rows.set(productId, found);
      return found;
    };
    for (const s of stocks) {
      if (!keep({ routeId: s.routeId })) continue;
      const r = row(s.productId);
      const q = Number(s.quantitySent);
      if (opening && r.opening === null && s.openingQuantity !== null)
        r.opening = Number(s.openingQuantity);
      r[s.crate === 'ORDER' ? 'sentOrders' : 'sentExtra'] += q;
      r.sent += q;
    }
    const money: MoneySplit = {
      cash: 0,
      upi: 0,
      card: 0,
      other: 0,
      upiPending: 0,
      payLater: 0,
      received: 0,
      total: 0,
    };
    for (const s of sales) {
      const o = s.farmerMarketOrder!;
      if (!keep(o)) continue;
      row(s.productId)[o.orderType === 'PRE_ORDER' ? 'handedOver' : 'walkIn'] +=
        Number(s.quantity);
      const paid = s.paymentTransactions.reduce((n, t) => {
        const a = Number(t.amount);
        const k =
          t.mode === 'CASH'
            ? 'cash'
            : t.mode === 'UPI'
              ? 'upi'
              : t.mode === 'HDFC'
                ? 'card'
                : 'other';
        money[k] += a;
        return n + a;
      }, 0);
      const due = Number(s.pendingAmount);
      money.received += paid;
      money[s.pendingMode === 'UPI' ? 'upiPending' : 'payLater'] += due;
      money.total += paid + due;
    }
    const field = {
      GIFT: 'gift',
      SAMPLE: 'sample',
      DAMAGE: 'damage',
      RETURN: 'returned',
    } as const;
    for (const m of moves)
      if (keep({ routeId: m.marketRouteId }))
        row(m.productId)[field[m.movementType as keyof typeof field]] += Number(
          m.quantity,
        );
    const list = [...rows.values()]
      .map((r) => {
        const out = { ...r };
        out.difference =
          r.sent -
          r.handedOver -
          r.walkIn -
          r.gift -
          r.sample -
          r.damage -
          r.returned;
        for (const k of NUMS) out[k] = r2(out[k]);
        return out;
      })
      .sort((a, b) => a.product.localeCompare(b.product));
    const totals = Object.fromEntries(
      NUMS.map((k) => [k, r2(list.reduce((n, r) => n + r[k], 0))]),
    ) as ReportSection['totals'];
    for (const k of Object.keys(money) as (keyof MoneySplit)[])
      money[k] = r2(money[k]);
    const pre = orders.filter(
      (o) =>
        keep(o) &&
        (o.status !== 'CANCELLED' || o.cancelReason?.startsWith(NOT_COLLECTED)),
    );
    return {
      ...head,
      rows: list,
      totals,
      money,
      preOrders: {
        total: pre.length,
        handedOver: pre.filter((o) => o.status === 'COMPLETED').length,
        uncollected: pre.filter((o) => o.status !== 'COMPLETED').length,
      },
    };
  };

  return {
    marketDayId,
    marketDate: day.marketDate,
    name: day.venue,
    status: day.status,
    combined: build({ id: null, name: 'All cars' }, () => true, true),
    cars: day.routes.map((r) =>
      build(
        {
          id: r.id,
          name: r.name,
          closed: !!r.closedAt,
          note: r.closeNote,
        },
        (x) => x.routeId === r.id,
      ),
    ),
    // Stock travels by car, so a pickup point shows what was handed over and sold there.
    pickupPoints: day.pickupPoints.map((p) =>
      build(
        {
          id: p.id,
          name: p.name,
          car: day.routes.find((r) => r.id === p.routeId)?.name,
        },
        (x) => 'pickupPointId' in x && x.pickupPointId === p.id,
      ),
    ),
  };
}

/** Start of the reason written on a pre-order nobody collected (the report counts these). */
export const NOT_COLLECTED = 'Not collected';
