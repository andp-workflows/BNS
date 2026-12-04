/** Checkout and order rules on top of the OPS client. No Next imports (unit tested). */
import { applyPriceGuard } from "./price-guard.ts";
import type { OpsAvailability, OpsProduct } from "../catalogue.ts";
import { orderNumber, orderNumberKey, parseBag, phoneDigits, validateCheckout } from "../rules.ts";
import type { CheckoutForm, FieldErrors } from "../rules.ts";
import type { BagLine, OrderView, PayMethod } from "../types.ts";
import { OpsError } from "./ops.ts";

export interface Ops {
  get<T>(path: string, o?: { clientIp?: string }): Promise<T>;
  post<T>(path: string, body: unknown, o?: { clientIp?: string }): Promise<T>;
}

export interface OpsCustomer {
  id: string;
  customerName: string;
  phoneNormalized: string | null;
  isActive: boolean;
  mergedIntoId: string | null;
  createdAt: string;
}
export interface OpsOrder {
  id: string;
  customerId: string;
  orderType: string;
  status: string;
  createdAt: string;
  items: { productId: string; quantity: string | number; unitPrice: string | number; product?: { productName: string; variantOrSize: string } }[];
  packaging?: { status: string } | null;
  dispatch?: { status: string } | null;
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  total: number | string;
}

export async function availability(ops: Ops, ids: string[]): Promise<OpsAvailability[]> {
  const out: OpsAvailability[] = [];
  for (let i = 0; i < ids.length; i += 50)
    out.push(...(await ops.get<OpsAvailability[]>(`/orders/availability?productIds=${ids.slice(i, i + 50).join(",")}`)));
  return out;
}

/** Everyone (not merged) with exactly this mobile number, oldest first. */
export async function customersByPhone(ops: Ops, phone: string): Promise<OpsCustomer[]> {
  const page = await ops.get<{ items: OpsCustomer[] }>(`/customers?q=${phone}&pageSize=50`);
  return page.items
    .filter((c) => c.phoneNormalized === phone && !c.mergedIntoId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

const sameName = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, " ") === b.trim().toLowerCase().replace(/\s+/g, " ");

/** Match by phone first (same name preferred, else the oldest), otherwise create (D73). */
export async function findOrCreateCustomer(ops: Ops, form: CheckoutForm): Promise<string> {
  const pick = async () => {
    const found = (await customersByPhone(ops, form.phone)).filter((c) => c.isActive);
    return (found.find((c) => sameName(c.customerName, form.name)) ?? found[0])?.id;
  };
  const existing = await pick();
  if (existing) return existing;
  try {
    const c = await ops.post<{ id: string }>("/customers", {
      customerName: form.name,
      phone: form.phone,
      address: `${form.address}, ${form.city} ${form.pincode}`.slice(0, 255),
    });
    return c.id;
  } catch (e) {
    // Two checkouts with the same new number at once: OPS refuses the second, so use the first.
    if (e instanceof OpsError && e.status === 409) {
      const again = await pick();
      if (again) return again;
    }
    throw e;
  }
}

export type CheckoutResult =
  | { kind: "ok"; orderId: string; total: number; method: PayMethod }
  | { kind: "invalid"; errors: FieldErrors }
  | { kind: "stock"; lines: { productId: string; available: number }[] };

/**
 * validate → fresh products and availability → customer → WEBSITE order.
 * The browser's bag is product ids and quantities only; every price comes from OPS.
 */
export async function placeOrder(ops: Ops, body: { bag?: unknown; form?: unknown }, o: { clientIp?: string } = {}): Promise<CheckoutResult> {
  const bag = parseBag(body.bag);
  if (!bag) return { kind: "invalid", errors: { bag: "Your bag is empty." } };
  const v = validateCheckout((body.form ?? {}) as Partial<Record<keyof CheckoutForm, unknown>>);
  if (!v.ok) return { kind: "invalid", errors: v.errors };

  const ids = bag.map((l) => l.productId);
  const [products, avail] = await Promise.all([ops.get<OpsProduct[]>("/products?active=true&website=true"), availability(ops, ids)]);
  const sellable = applyPriceGuard(products);
  const left = new Map(avail.map((a) => [a.productId, sellable.has(a.productId) ? Math.max(0, Math.floor(Number(a.available))) : 0]));
  const short = shortLines(bag, left);
  if (short.length) return { kind: "stock", lines: short };

  const customerId = await findOrCreateCustomer(ops, v.form);
  const payload = {
    customerId,
    orderType: "WEBSITE" as const,
    items: bag.map(({ productId, quantity }) => ({ productId, quantity })),
    notes: `Website order. Deliver to: ${v.form.name}, ${v.form.address}, ${v.form.city} ${v.form.pincode}. Mobile +91 ${v.form.phone}.`,
  };
  try {
    const order = await ops.post<OpsOrder>("/orders", payload, o);
    return { kind: "ok", orderId: order.id, total: Number(order.total), method: v.form.method };
  } catch (e) {
    if (e instanceof OpsError && e.status === 409) {
      // Someone else took the last units between our check and the order.
      const now = new Map((await availability(ops, ids)).map((a) => [a.productId, Math.max(0, Math.floor(Number(a.available)))]));
      return { kind: "stock", lines: shortLines(bag, now) };
    }
    throw e;
  }
}

function shortLines(bag: BagLine[], left: Map<string, number>) {
  return bag.filter((l) => l.quantity > (left.get(l.productId) ?? 0)).map((l) => ({ productId: l.productId, available: left.get(l.productId) ?? 0 }));
}

/** D67: OPS has CASH, UPI, HDFC, PENDING. UPI → UPI; card and netbanking → HDFC (the bank mode). */
export const opsMode = (m: PayMethod): "UPI" | "HDFC" => (m === "UPI" ? "UPI" : "HDFC");

/** Records the full OPS total as paid. Safe to repeat: an already paid order is success. */
export async function recordPayment(ops: Ops, orderId: string, method: PayMethod): Promise<"paid" | "cancelled"> {
  const order = await ops.get<OpsOrder>(`/orders/${orderId}`);
  if (order.paymentStatus === "PAID") return "paid";
  if (order.status === "CANCELLED") return "cancelled";
  try {
    await ops.post("/payments", { orderId, mode: opsMode(method), amount: Number(order.total) });
    return "paid";
  } catch (e) {
    if (e instanceof OpsError && e.status === 409) {
      const again = await ops.get<OpsOrder>(`/orders/${orderId}`);
      if (again.paymentStatus === "PAID") return "paid";
    }
    throw e;
  }
}

/** The limited customer view: no name, phone, address or notes. */
export function toOrderView(o: OpsOrder): OrderView {
  const rank = ["PENDING", "CONFIRMED", "DISPATCHED", "DELIVERED"].indexOf(o.status);
  const packed = o.packaging?.status === "PACKED";
  const out = rank >= 2 || o.dispatch?.status === "DISPATCHED" || o.dispatch?.status === "DELIVERED";
  const delivered = rank >= 3 || o.dispatch?.status === "DELIVERED";
  return {
    id: o.id,
    number: orderNumber(o.id),
    placedAt: o.createdAt,
    status: o.status,
    paymentStatus: o.paymentStatus,
    items: o.items.map((i) => ({ name: i.product?.productName ?? "Product", size: i.product?.variantOrSize ?? "", quantity: Number(i.quantity), price: Number(i.unitPrice) })),
    total: Number(o.total),
    cancelled: o.status === "CANCELLED",
    steps: [
      { label: "Placed", done: true },
      { label: "Confirmed", done: rank >= 1 || packed || out },
      { label: "Packed", done: packed || out },
      { label: "Dispatched", done: out },
      { label: "Delivered", done: delivered },
    ],
  };
}

/** Both the mobile number and the order number must match; otherwise nothing is shown. */
export async function trackOrder(ops: Ops, body: { phone?: unknown; number?: unknown }): Promise<OrderView | null> {
  const phone = phoneDigits(body.phone);
  const key = orderNumberKey(body.number);
  if (!phone || !key) return null;
  for (const c of (await customersByPhone(ops, phone)).slice(0, 10)) {
    const orders = await ops.get<OpsOrder[]>(`/orders?customerId=${c.id}&source=WEBSITE`);
    const hit = orders.find((o) => o.orderType === "WEBSITE" && o.customerId === c.id && o.id.toLowerCase().startsWith(key));
    if (hit) return toOrderView(await ops.get<OpsOrder>(`/orders/${hit.id}`));
  }
  return null;
}
