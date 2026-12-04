/** Payment providers (TASK-17 §3.4). The provider is chosen by SHOP_PAYMENT_PROVIDER; no Next imports. */
import type { PayMethod } from "../types.ts";
import type { Ops } from "./checkout.ts";
import { recordPayment } from "./checkout.ts";

export interface PaymentOrder {
  orderId: string;
  total: number;
  method: PayMethod;
}
export type PaymentOutcome = "paid" | "failed" | "cancelled" | "unpaid";

export interface PaymentProvider {
  id: "demo" | "none" | "razorpay" | "cashfree";
  /** Words for "Paid securely through …". */
  label: string;
  /** Where the customer goes after the order is placed. */
  createPayment(order: PaymentOrder): Promise<{ next: string }>;
  /** Called by the pay page (demo) or, later, by a verified gateway webhook. */
  confirm(ops: Ops, order: PaymentOrder, result: "pay" | "fail"): Promise<PaymentOutcome>;
}

/** Demo: a labelled page with Pay and Fail. No money moves; Pay records the payment in OPS. */
export const demoProvider: PaymentProvider = {
  id: "demo",
  label: "demo payments (no money moves)",
  createPayment: async (o) => ({ next: `/pay/${o.orderId}` }),
  confirm: async (ops, o, result) => (result === "pay" ? recordPayment(ops, o.orderId, o.method) : "failed"),
};

/** None (production default until Parth picks a gateway): the order stays UNPAID; OPS collects. */
export const noneProvider: PaymentProvider = {
  id: "none",
  label: "Bhini Naturals",
  createPayment: async (o) => ({ next: `/order/${o.orderId}` }),
  confirm: async () => "unpaid",
};

/**
 * Gateway stub (D68 = D59–D63). TODO when Parth picks one:
 *  1. createPayment: create a gateway order server-side for `total` and return its hosted page.
 *  2. A webhook route that verifies the signature, then calls recordPayment once.
 *  3. confirm: never trust the browser; only a verified webhook or a server-side status check.
 * Not implemented on purpose: it calls no external service.
 */
export function gatewayStub(id: "razorpay" | "cashfree"): PaymentProvider {
  const todo = async (): Promise<never> => {
    throw new Error(`Payment provider "${id}" is not implemented yet (D68)`);
  };
  return { id, label: id, createPayment: todo, confirm: todo };
}

const isLocal = (url: string | undefined) => {
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url ?? "").hostname);
  } catch {
    return false;
  }
};

/**
 * Demo payments need SHOP_DEMO=1 and either an OPS API on this machine or STAGING=1 (the staging site,
 * synthetic data only; D93), so they can never mark a real order paid. Never set STAGING on production.
 */
export function paymentProvider(env: Record<string, string | undefined> = process.env): PaymentProvider {
  const id = env.SHOP_PAYMENT_PROVIDER ?? "none";
  if (id === "demo") {
    if (env.SHOP_DEMO !== "1" || !(isLocal(env.SHOP_OPS_API_URL) || env.STAGING === "1"))
      throw new Error("Demo payments need SHOP_DEMO=1 and a local OPS API or STAGING=1");
    return demoProvider;
  }
  if (id === "none" || id === "") return noneProvider;
  if (id === "razorpay" || id === "cashfree") return gatewayStub(id);
  throw new Error(`Unknown SHOP_PAYMENT_PROVIDER "${id}"`);
}
