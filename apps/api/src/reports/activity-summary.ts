import { PrismaClient } from '@prisma/client';

import { dateRange } from '../common/date-range';

/**
 * R3 (BRD 10.18): ONE activity summary. Each activity type has a single source,
 * so nothing is counted twice:
 * - BATCH_CREATED / BATCH_UPDATED / PRODUCTION_ENTRY: AuditLog
 * - RAW_MATERIAL_REF: RawMaterialReference
 * - PACKING: bulk = PackingRunLine (units, run.packedById); Krishna pack = AuditLog
 *   `batch.pack`. The IN movements both paths create are NOT counted again.
 * - STOCK_UPDATE: every other StockMovement (count + qty)
 * - MARKET_ENTRY: StockMovements with a marketDayId + FM walk-in orders
 * - PAYMENT_UPDATE: AuditLog payment.create / payment.update / sale.payment
 * - ORDER_PACKED: AuditLog packaging.packed (units = quantity packed, TASK-13);
 *   the OUT movements of order packing are not counted again as STOCK_UPDATE
 * No money and no incentive value.
 */
export const ACTIVITY_TYPES = [
  'BATCH_CREATED',
  'BATCH_UPDATED',
  'PRODUCTION_ENTRY',
  'RAW_MATERIAL_REF',
  'PACKING',
  'STOCK_UPDATE',
  'MARKET_ENTRY',
  'PAYMENT_UPDATE',
  'ORDER_PACKED',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export type GroupBy = 'employee' | 'product' | 'batch';
export const INCENTIVE_FORMULA = 'not configured (awaiting Bhini approval)';

/** Krishna's pack note. Shortcut: only used for packs recorded before the
 * `batch.pack` audit link existed; replace with a link column if notes change. */
const KRISHNA_PACK_NOTE = 'Packed production ';

const AUDIT_TYPES: Record<string, ActivityType> = {
  'batch.create': 'BATCH_CREATED',
  'bulk.create': 'BATCH_CREATED',
  'batch.update': 'BATCH_UPDATED',
  'bulk.update': 'BATCH_UPDATED',
  'batch.production': 'PRODUCTION_ENTRY',
  'batch.pack': 'PACKING',
  'payment.create': 'PAYMENT_UPDATE',
  'payment.update': 'PAYMENT_UPDATE',
  'sale.payment': 'PAYMENT_UPDATE',
  'packaging.packed': 'ORDER_PACKED',
};

export interface ActivityFilters {
  groupBy?: GroupBy;
  from?: string;
  to?: string;
  userId?: string;
  productId?: string;
  batchId?: string;
}

interface Event {
  type: ActivityType;
  userId: string;
  batchId: string | null; // Batch id, or BulkBatch id for bulk-level activity
  bulk: boolean;
  units: number;
  qty: number;
}

type Db = Pick<
  PrismaClient,
  | 'auditLog'
  | 'rawMaterialReference'
  | 'packingRunLine'
  | 'stockMovement'
  | 'sale'
  | 'farmerMarketOrder'
  | 'batch'
  | 'bulkBatch'
  | 'user'
>;

export async function activitySummary(db: Db, f: ActivityFilters) {
  const at = dateRange(f.from, f.to);
  const user = f.userId;
  const events: Event[] = [];
  const push = (e: Omit<Event, 'units' | 'qty'> & Partial<Event>) =>
    events.push({ units: 0, qty: 0, ...e });
  const a = (v: unknown) => (v ?? {}) as Record<string, unknown>;

  const [audit, refs, lines, walkIns] = await Promise.all([
    db.auditLog.findMany({
      where: {
        action: { in: Object.keys(AUDIT_TYPES) },
        ...(user ? { actorId: user } : {}),
        ...(at ? { createdAt: at } : {}),
      },
    }),
    db.rawMaterialReference.findMany({
      where: {
        ...(user ? { createdById: user } : {}),
        ...(at ? { createdAt: at } : {}),
      },
    }),
    db.packingRunLine.findMany({
      where: {
        packingRun: {
          ...(user ? { packedById: user } : {}),
          ...(at ? { packedAt: at } : {}),
        },
      },
      include: { packingRun: { select: { packedById: true } } },
    }),
    db.farmerMarketOrder.findMany({
      where: {
        orderType: 'WALK_IN',
        ...(user ? { userId: user } : {}),
        ...(at ? { createdAt: at } : {}),
      },
      select: { userId: true },
    }),
  ]);

  // IN movements already counted as PACKING (all time, not only this window).
  // TASK-13 WP-A: OUT movements of order packing are counted once, as ORDER_PACKED.
  const [allLinkedLines, allPackAudit, orderPackSales] = await Promise.all([
    db.packingRunLine.findMany({ select: { stockMovementId: true } }),
    db.auditLog.findMany({
      where: { action: 'batch.pack' },
      select: { after: true },
    }),
    db.sale.findMany({
      where: { orderId: { not: null }, stockMovementId: { not: null } },
      select: { stockMovementId: true },
    }),
  ]);
  const packedMovementIds = new Set<string>([
    ...allLinkedLines.map((l) => l.stockMovementId),
    ...orderPackSales.map((x) => x.stockMovementId!),
    ...allPackAudit.map((x) => {
      const linked = a(x.after).stockMovementId;
      return typeof linked === 'string' ? linked : '';
    }),
  ]);

  const movements = await db.stockMovement.findMany({
    where: {
      ...(user ? { userId: user } : {}),
      ...(at ? { createdAt: at } : {}),
    },
    select: {
      id: true,
      userId: true,
      batchId: true,
      marketDayId: true,
      quantity: true,
      movementType: true,
      note: true,
    },
  });

  for (const x of audit) {
    const type = AUDIT_TYPES[x.action];
    const bulk = x.entityType === 'BulkBatch';
    const onBatch = x.entityType === 'Batch' || bulk;
    push({
      type,
      userId: x.actorId,
      batchId: onBatch ? x.entityId : null,
      bulk,
      units:
        type === 'PACKING'
          ? Number(a(x.after).packedQuantity ?? 0)
          : type === 'ORDER_PACKED'
            ? Number(a(x.after).units ?? 0)
            : 0,
    });
  }
  for (const r of refs) {
    push({
      type: 'RAW_MATERIAL_REF',
      userId: r.createdById,
      batchId: r.batchId ?? r.bulkBatchId,
      bulk: !r.batchId,
    });
  }
  for (const l of lines) {
    push({
      type: 'PACKING',
      userId: l.packingRun.packedById,
      batchId: l.batchId,
      bulk: false,
      units: Number(l.units),
    });
  }
  for (const m of movements) {
    if (packedMovementIds.has(m.id)) continue;
    if (m.movementType === 'IN' && m.note?.startsWith(KRISHNA_PACK_NOTE)) {
      // Legacy Krishna pack without the audit link: counted once, as PACKING.
      push({
        type: 'PACKING',
        userId: m.userId,
        batchId: m.batchId,
        bulk: false,
        units: Number(m.quantity),
      });
      continue;
    }
    push({
      type: m.marketDayId ? 'MARKET_ENTRY' : 'STOCK_UPDATE',
      userId: m.userId,
      batchId: m.batchId,
      bulk: false,
      qty: Number(m.quantity),
    });
  }
  for (const w of walkIns)
    push({
      type: 'MARKET_ENTRY',
      userId: w.userId,
      batchId: null,
      bulk: false,
    });

  // Labels and product of each batch.
  const batchIds = [
    ...new Set(
      events.filter((e) => e.batchId && !e.bulk).map((e) => e.batchId!),
    ),
  ];
  const bulkIds = [
    ...new Set(
      events.filter((e) => e.batchId && e.bulk).map((e) => e.batchId!),
    ),
  ];
  const userIds = [...new Set(events.map((e) => e.userId))];
  const [batches, bulks, users] = await Promise.all([
    db.batch.findMany({
      where: { id: { in: batchIds } },
      select: {
        id: true,
        batchNumber: true,
        product: {
          select: { id: true, productName: true, variantOrSize: true },
        },
      },
    }),
    db.bulkBatch.findMany({
      where: { id: { in: bulkIds } },
      select: { id: true, code: true },
    }),
    db.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, fullName: true, role: true },
    }),
  ]);
  const batchOf = new Map(batches.map((b) => [b.id, b]));
  const bulkOf = new Map(bulks.map((b) => [b.id, b]));
  const userOf = new Map(users.map((u) => [u.id, u]));
  const productOf = (e: Event) =>
    e.batchId && !e.bulk ? batchOf.get(e.batchId)?.product : undefined;

  const filtered = events.filter(
    (e) =>
      (!f.productId || productOf(e)?.id === f.productId) &&
      (!f.batchId || e.batchId === f.batchId),
  );

  const groupBy: GroupBy = f.groupBy ?? 'employee';
  const keyOf = (e: Event): [string, string] => {
    if (groupBy === 'employee') {
      const u = userOf.get(e.userId);
      return [
        e.userId,
        u
          ? `${u.fullName} (${u.role === 'ADMIN' ? 'Owner' : 'Staff'})`
          : e.userId,
      ];
    }
    if (groupBy === 'product') {
      const p = productOf(e);
      return p
        ? [p.id, `${p.productName} ${p.variantOrSize}`]
        : ['none', e.bulk ? '(bulk batch, no product)' : '(no product)'];
    }
    if (!e.batchId) return ['none', '(no batch)'];
    return e.bulk
      ? [e.batchId, `Bulk ${bulkOf.get(e.batchId)?.code ?? e.batchId}`]
      : [e.batchId, batchOf.get(e.batchId)?.batchNumber ?? e.batchId];
  };

  const empty = () =>
    Object.fromEntries(ACTIVITY_TYPES.map((t) => [t, 0])) as Record<
      ActivityType,
      number
    >;
  const rows = new Map<
    string,
    {
      key: string;
      label: string;
      counts: Record<ActivityType, number>;
      total: number;
      unitsPacked: number;
      orderUnits: number;
      stockQty: number;
    }
  >();
  const totals = {
    counts: empty(),
    total: 0,
    unitsPacked: 0,
    orderUnits: 0,
    stockQty: 0,
  };
  for (const e of filtered) {
    const [key, label] = keyOf(e);
    const row = rows.get(key) ?? {
      key,
      label,
      counts: empty(),
      total: 0,
      unitsPacked: 0,
      orderUnits: 0,
      stockQty: 0,
    };
    for (const t of [row, totals]) {
      t.counts[e.type] += 1;
      t.total += 1;
      // Units packed into stock (PACKING) vs units packed into orders (TASK-13).
      if (e.type === 'ORDER_PACKED') t.orderUnits += e.units;
      else t.unitsPacked += e.units;
      t.stockQty += e.qty;
    }
    rows.set(key, row);
  }

  return {
    groupBy,
    filters: {
      from: f.from ?? null,
      to: f.to ?? null,
      userId: f.userId ?? null,
      productId: f.productId ?? null,
      batchId: f.batchId ?? null,
    },
    activityTypes: ACTIVITY_TYPES,
    rows: [...rows.values()].sort(
      (x, y) => y.total - x.total || x.label.localeCompare(y.label),
    ),
    totals,
    incentiveFormula: INCENTIVE_FORMULA,
  };
}
