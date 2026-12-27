/**
 * TASK-27: an order can be invoiced as soon as it is confirmed, paid or not.
 * Same rule as the API (invoice.service.ts). null = ready.
 */
export interface InvoiceBlocker {
  short: string;
  text: string;
  href: string;
  link: string;
}

export function invoiceBlocker(order: { id: string; status: string }): InvoiceBlocker | null {
  if (order.status === "PENDING")
    return {
      short: "confirm the order first",
      text: "Confirm this order first, then create its invoice.",
      href: `/orders/${order.id}`,
      link: "Open the order",
    };
  if (order.status === "CANCELLED")
    return {
      short: "cancelled",
      text: "This order is cancelled, so it can’t have an invoice.",
      href: `/orders/${order.id}`,
      link: "Open the order",
    };
  return null;
}
