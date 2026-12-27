/** Money and payment words used on every screen (TASK-27). One place, so they always read the same. */
export const rupees = (v: number | string | null | undefined) =>
  `₹${Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const MODE_LABEL: Record<string, string> = {
  UPI: "UPI",
  BANK_TRANSFER: "Bank transfer",
  HDFC: "Card",
  CASH: "Cash",
  PENDING: "Not received yet",
};
/** For orders: UPI first (R6). Market billing keeps its own order. */
export const RECEIVED_MODES = ["UPI", "BANK_TRANSFER", "HDFC", "CASH"] as const;

export const ORDER_STATUS: Record<string, string> = {
  PENDING: "Draft",
  CONFIRMED: "Confirmed",
  DISPATCHED: "Dispatched",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const ORDER_VS_INVOICE = "Order = what the customer asked for. Invoice = the bill you send them.";

interface MoneyOrder {
  items?: { quantity: number | string; unitPrice: number | string }[];
  shippingCharge?: number | string | null;
  payment?: { mode: string; amount: number | string } | null;
}
const round = (v: number) => Math.round(v * 100) / 100;

/** Same rule as the API (payment/dues.ts). */
export function orderMoney(order?: MoneyOrder | null) {
  const items = round((order?.items ?? []).reduce((s, i) => s + Number(i.quantity) * Number(i.unitPrice), 0));
  const shipping = Number(order?.shippingCharge ?? 0);
  const total = round(items + shipping);
  const paid = order?.payment && order.payment.mode !== "PENDING" ? Number(order.payment.amount) : 0;
  return { items, shipping, total, paid, due: Math.max(0, round(total - paid)) };
}

export function apiError(err: unknown, fallback = "Something went wrong. Please try again.") {
  // lib/api.ts already turned the message into plain words (a file download carries it only here).
  const e = err as { isAxiosError?: boolean; message?: string };
  return (e?.isAxiosError && e.message) || fallback;
}
