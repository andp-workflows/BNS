import { dropStock, rememberOrder, state } from "@/lib/server/app";
import { placeOrder, type CheckoutResult } from "@/lib/server/checkout";
import { failure, forwardIp, guarded, json } from "@/lib/server/http";
import { paymentProvider } from "@/lib/server/pay";

/** A double tap on Pay (same key) places one order. */
const recent = new Map<string, { at: number; result: Promise<CheckoutResult> }>();

export async function POST(req: Request) {
  const g = await guarded(req, { name: "checkout", perMinute: 10 });
  if (g instanceof Response) return g;
  const key = typeof g.body.key === "string" && /^[\w-]{16,64}$/.test(g.body.key) ? g.body.key : null;
  try {
    const provider = paymentProvider();
    const now = Date.now();
    for (const [k, v] of recent) if (now - v.at > 600_000) recent.delete(k);
    let entry = key ? recent.get(key) : undefined;
    if (!entry) {
      entry = { at: now, result: placeOrder(state().ops, g.body, { clientIp: forwardIp(g.ip) }) };
      if (key) recent.set(key, entry);
    }
    let result: CheckoutResult;
    try {
      result = await entry.result;
    } catch (e) {
      if (key) recent.delete(key);
      throw e;
    }
    if (result.kind !== "ok" && key) recent.delete(key); // fix the form or the bag, then try again
    dropStock();
    if (result.kind === "invalid") return json({ errors: result.errors }, 400);
    if (result.kind === "stock") return json({ stock: result.lines, error: "Someone just bought the last of these. We've updated your bag." }, 409);
    await rememberOrder({ id: result.orderId, method: result.method });
    const { next } = await provider.createPayment({ orderId: result.orderId, total: result.total, method: result.method });
    return json({ next });
  } catch (e) {
    return failure(e);
  }
}
