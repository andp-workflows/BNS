import { state } from "@/lib/server/app";
import { trackOrder } from "@/lib/server/checkout";
import { failure, guarded, json } from "@/lib/server/http";

export async function POST(req: Request) {
  const g = await guarded(req, { name: "track", perMinute: 10 });
  if (g instanceof Response) return g;
  try {
    const order = await trackOrder(state().ops, g.body);
    // The same answer whether the phone or the order number is wrong.
    return order ? json({ order }) : json({ error: "We couldn't find an order with that mobile number and order number." }, 404);
  } catch (e) {
    return failure(e);
  }
}
