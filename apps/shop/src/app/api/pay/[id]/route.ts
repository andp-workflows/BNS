import { dropStock, readOwnOrders, state } from "@/lib/server/app";
import { failure, guarded, json } from "@/lib/server/http";
import { paymentProvider } from "@/lib/server/pay";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guarded(req, { name: "pay", perMinute: 20 });
  if (g instanceof Response) return g;
  const { id } = await ctx.params;
  const own = (await readOwnOrders()).find((o) => o.id === id);
  if (!own) return json({ error: "We can't find this order on this device." }, 404);
  const result = g.body.result === "pay" ? "pay" : "fail";
  try {
    const outcome = await paymentProvider().confirm(state().ops, { orderId: id, total: 0, method: own.method }, result);
    dropStock();
    return json({ outcome });
  } catch (e) {
    return failure(e);
  }
}
