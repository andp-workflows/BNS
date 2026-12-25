/**
 * TASK-26: what still has to happen before an order can be invoiced, in plain words.
 * Same rule as the API (invoice.service.ts): confirmed (or already shipped), and a payment recorded.
 * Packing is NOT needed first. null = ready.
 */
export interface InvoiceBlocker {
  short: string;
  text: string;
  href: string;
  link: string;
}

export function invoiceBlocker(order: {
  id: string;
  status: string;
  paymentStatus?: string;
}): InvoiceBlocker | null {
  if (order.status === "CANCELLED") {
    return {
      short: "cancelled",
      text: "This order is cancelled, so it cannot have an invoice.",
      href: "/orders",
      link: "Open Orders",
    };
  }
  if (!["CONFIRMED", "DISPATCHED", "DELIVERED"].includes(order.status)) {
    return {
      short: "confirm the order first",
      text: "Confirm this order before creating its invoice: open the order and change Status to CONFIRMED.",
      href: `/orders?order=${order.id}`,
      link: "Open the order",
    };
  }
  if (order.paymentStatus === "UNPAID") {
    return {
      short: "record a payment first",
      text: "Record a payment for this order before creating its invoice. Part of the amount is enough.",
      href: `/payments?order=${order.id}`,
      link: "Record a payment",
    };
  }
  return null;
}
