import { priceLines } from "@/lib/catalogue";
import { isUuid } from "@/lib/rules";
import { getCatalogue } from "@/lib/server/app";
import { failure, guarded, json } from "@/lib/server/http";

/** Names, prices and stock for the ids in the bag. Prices come from OPS, never from the browser. */
export async function POST(req: Request) {
  const g = await guarded(req, { name: "bag", perMinute: 120 });
  if (g instanceof Response) return g;
  const ids = (Array.isArray(g.body.ids) ? g.body.ids : []).filter(isUuid).slice(0, 60);
  try {
    return json({ lines: ids.length ? priceLines(await getCatalogue(), ids) : [] });
  } catch (e) {
    return failure(e);
  }
}
