import { dmy } from '../common/ist';
import { Prisma, PrismaClient } from '@prisma/client';

import { dateRange } from '../common/date-range';

/**
 * P1: the ONE dues rule, used everywhere dues are shown.
 * - Orders: total = Σ qty×unitPrice + the order's shipping charge (TASK-27); due = total − collected (Payment.amount unless mode PENDING).
 * - Market / walk-in sales (orderId = null): due = Sale.pendingAmount.
 * - One source per sale: order-linked sales are covered by the order's Payment,
 *   so a Sale with an orderId never counts toward dues.
 * - CANCELLED orders owe nothing. Historical PENDING/UNKNOWN never count.
 */
export type OrderPaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';

type Num = Prisma.Decimal | number | string;
const n = (v: Num | null | undefined) => Number(v ?? 0);
export const money = (v: number) => Math.round(v * 100) / 100;

interface OrderMoney {
  items?: { quantity: Num; unitPrice: Num }[];
  shippingCharge?: Num | null;
  payment?: { mode: string; amount: Num } | null;
}

/** The items alone, without shipping. */
export const orderItemsTotal = (order: OrderMoney): number =>
  money(
    (order.items ?? []).reduce((s, i) => s + n(i.quantity) * n(i.unitPrice), 0),
  );

export function orderTotal(order: OrderMoney): number {
  return money(orderItemsTotal(order) + n(order.shippingCharge));
}

/** What a payment mode is called on screens, invoices and exports. */
export const MODE_LABEL: Record<string, string> = {
  UPI: 'UPI',
  BANK_TRANSFER: 'Bank transfer',
  HDFC: 'Card',
  CASH: 'Cash',
  PENDING: 'Not received yet',
};

export function orderCollected(order: OrderMoney): number {
  return order.payment && order.payment.mode !== 'PENDING'
    ? money(n(order.payment.amount))
    : 0;
}

export function orderDue(order: OrderMoney): number {
  return money(Math.max(0, orderTotal(order) - orderCollected(order)));
}

export function orderPaymentStatus(order: OrderMoney): OrderPaymentStatus {
  const collected = orderCollected(order);
  if (collected <= 0) return 'UNPAID';
  return collected < orderTotal(order) ? 'PARTIAL' : 'PAID';
}

/** Market / walk-in sales that still owe money (one source per sale). */
export const MARKET_DUE_WHERE = {
  orderId: null,
  paymentStatus: 'PENDING',
  pendingAmount: { gt: 0 },
} satisfies Prisma.SaleWhereInput;

export interface DuesFilters {
  customerId?: string;
  customerIds?: string[];
  marketDayId?: string;
  source?: 'ORDER' | 'MARKET';
  status?: 'UNPAID' | 'PARTIAL';
  from?: string;
  to?: string;
}

export interface DueRow {
  type: 'ORDER' | 'MARKET';
  id: string;
  reference: string;
  customerId: string | null;
  customerName: string | null;
  date: Date;
  total: number | null;
  collected: number;
  due: number;
  status: 'UNPAID' | 'PARTIAL';
  marketDayId?: string;
  saleId?: string;
  orderId?: string;
  paymentId?: string | null;
  /** TASK-27: the customer pays after the goods arrive (their own group in Dues). */
  paysAfterDelivery: boolean;
  /** Money announced but not received: how much, and how it is expected. */
  expected: { amount: number; mode: string | null } | null;
}

type Db = Pick<PrismaClient, 'order' | 'sale'>;

/** P6: every open due, filtered. Orders and market sales, newest first. */
export async function loadDues(db: Db, f: DuesFilters = {}) {
  const createdAt = dateRange(f.from, f.to);
  const customer = f.customerId
    ? f.customerId
    : f.customerIds
      ? { in: f.customerIds }
      : undefined;
  const rows: DueRow[] = [];

  if (f.source !== 'MARKET' && !f.marketDayId) {
    const orders = await db.order.findMany({
      where: {
        status: { not: 'CANCELLED' },
        ...(customer ? { customerId: customer } : {}),
        ...(createdAt ? { createdAt } : {}),
      },
      include: { items: true, payment: true, customer: true },
      orderBy: { createdAt: 'desc' },
    });
    for (const o of orders) {
      const due = orderDue(o);
      if (due <= 0) continue;
      rows.push({
        type: 'ORDER',
        id: o.id,
        orderId: o.id,
        paymentId: o.payment?.id ?? null,
        reference: `${o.orderType} #${o.id.slice(0, 8)}`,
        customerId: o.customerId,
        customerName: o.customer.customerName,
        date: o.createdAt,
        total: orderTotal(o),
        collected: orderCollected(o),
        due,
        status: orderPaymentStatus(o) === 'PARTIAL' ? 'PARTIAL' : 'UNPAID',
        paysAfterDelivery: o.customer.paysAfterDelivery,
        expected: n(o.payment?.pendingAmount)
          ? {
              amount: Math.min(due, n(o.payment!.pendingAmount)),
              mode: o.payment!.pendingMode,
            }
          : null,
      });
    }
  }

  if (f.source !== 'ORDER') {
    const sales = await db.sale.findMany({
      where: {
        ...MARKET_DUE_WHERE,
        ...(createdAt ? { createdAt } : {}),
        ...(customer || f.marketDayId
          ? {
              farmerMarketOrder: {
                ...(customer ? { customerId: customer } : {}),
                ...(f.marketDayId ? { marketDayId: f.marketDayId } : {}),
              },
            }
          : {}),
      },
      include: {
        product: true,
        paymentTransactions: true,
        farmerMarketOrder: { include: { customer: true, marketDay: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    for (const s of sales) {
      const collected = money(
        s.paymentTransactions.reduce((sum, t) => sum + n(t.amount), 0),
      );
      const fmo = s.farmerMarketOrder;
      rows.push({
        type: 'MARKET',
        id: s.id,
        saleId: s.id,
        marketDayId: fmo?.marketDayId,
        reference: `${s.product.productName} ${s.product.variantOrSize}${
          fmo?.marketDay
            ? ` · ${fmo.marketDay.venue} ${dmy(fmo.marketDay.marketDate)}`
            : ''
        }`,
        customerId: fmo?.customerId ?? null,
        customerName: fmo?.customer?.customerName ?? fmo?.customerName ?? null,
        date: s.createdAt,
        total: null,
        collected,
        due: money(n(s.pendingAmount)),
        status: collected > 0 ? 'PARTIAL' : 'UNPAID',
        paysAfterDelivery: fmo?.customer?.paysAfterDelivery ?? false,
        expected: s.pendingMode
          ? { amount: money(n(s.pendingAmount)), mode: s.pendingMode }
          : null,
      });
    }
  }

  const filtered = f.status ? rows.filter((r) => r.status === f.status) : rows;
  filtered.sort((a, b) => b.date.getTime() - a.date.getTime());

  const byCustomer = new Map<
    string,
    {
      customerId: string | null;
      customerName: string | null;
      due: number;
      paysAfterDelivery: boolean;
    }
  >();
  for (const r of filtered) {
    const key = r.customerId ?? `walk-in:${r.customerName ?? ''}`;
    const t = byCustomer.get(key) ?? {
      customerId: r.customerId,
      customerName: r.customerName ?? 'Walk-in',
      due: 0,
      paysAfterDelivery: r.paysAfterDelivery,
    };
    t.due = money(t.due + r.due);
    byCustomer.set(key, t);
  }
  return {
    rows: filtered,
    customerTotals: [...byCustomer.values()].sort((a, b) => b.due - a.due),
    totalDue: money(filtered.reduce((s, r) => s + r.due, 0)),
    count: filtered.length,
  };
}
