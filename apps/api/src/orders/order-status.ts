import { OrderStatus, OrderType, Prisma } from '@prisma/client';

import { dateRange } from '../common/date-range';
import {
  OrderPaymentStatus,
  orderCollected,
  orderDue,
  orderPaymentStatus,
  orderTotal,
} from '../payment/dues';

/** Derived per-order statuses (O3). No schema change. */
export type PaymentStatus = OrderPaymentStatus;
export type InvoiceStatus = 'INVOICED' | 'NOT_INVOICED';

interface StatusSource {
  orderType?: string;
  status?: string;
  items?: {
    quantity: Prisma.Decimal | number | string;
    unitPrice: Prisma.Decimal | number | string;
  }[];
  shippingCharge?: Prisma.Decimal | number | string | null;
  payment?: { mode: string; amount: Prisma.Decimal | number | string } | null;
  invoice?: unknown;
  dispatch?: { status: string } | null;
}

/** TASK-08 P1: UNPAID / PARTIAL / PAID from the one dues rule (payment/dues.ts). */
export function paymentStatusOf(order: StatusSource): PaymentStatus {
  return orderPaymentStatus(order);
}

export function invoiceStatusOf(order: StatusSource): InvoiceStatus {
  return order.invoice ? 'INVOICED' : 'NOT_INVOICED';
}

export function dispatchStatusOf(order: StatusSource): string {
  return order.dispatch?.status ?? 'NOT_DISPATCHED';
}

export function withDerivedStatuses<
  T extends StatusSource & { status?: string },
>(order: T) {
  return {
    ...order,
    paymentStatus: paymentStatusOf(order),
    total: orderTotal(order),
    collected: orderCollected(order),
    due: order.status === 'CANCELLED' ? 0 : orderDue(order),
    invoiceStatus: invoiceStatusOf(order),
    dispatchStatus: dispatchStatusOf(order),
  };
}

/**
 * O6 (BRD 10.7 default): a WEBSITE order ships only when paid. DIRECT orders are
 * unchanged. The Dispatch task reuses this.
 */
export function canDispatch(order: StatusSource): {
  ok: boolean;
  reason?: string;
} {
  // TASK-13 WP-A: a cancelled order's packed stock went back; it never ships.
  if (order.status === 'CANCELLED') {
    return { ok: false, reason: 'A cancelled order cannot be dispatched' };
  }
  if (order.orderType === 'WEBSITE' && paymentStatusOf(order) !== 'PAID') {
    return {
      ok: false,
      reason:
        'Website orders must be paid before dispatch: record the payment first',
    };
  }
  return { ok: true };
}

export interface OrderFilters {
  source?: OrderType;
  status?: OrderStatus;
  from?: string;
  to?: string;
  customerId?: string;
}

/** O4: one where-clause for GET /orders and the orders export. `to` is inclusive (whole IST day). */
export function orderWhere(f: OrderFilters = {}): Prisma.OrderWhereInput {
  const createdAt = dateRange(f.from, f.to);
  return {
    ...(f.source ? { orderType: f.source } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.customerId ? { customerId: f.customerId } : {}),
    ...(createdAt ? { createdAt } : {}),
  };
}

export const ORDER_INCLUDE = {
  customer: true,
  items: { include: { product: true } },
  packaging: true,
  dispatch: true,
  payment: true,
  invoice: true,
} satisfies Prisma.OrderInclude;
