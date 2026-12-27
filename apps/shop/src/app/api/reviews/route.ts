import { isUuid } from "@/lib/rules";
import { json } from "@/lib/server/http";
import { allow, clientIp } from "@/lib/server/limit";
import { getReviews } from "@/lib/server/site";

/** TASK-23: one page of visible reviews for the Reviews panel and the product page (?page=, ?productId=). */
export async function GET(req: Request) {
  const ip = clientIp(req.headers);
  if (!allow(`reviews:${ip}`, 60)) return json({ error: "Too many tries. Please wait a minute." }, 429);
  const u = new URL(req.url);
  const page = Math.max(1, Math.min(Number(u.searchParams.get("page")) || 1, 500));
  const productId = u.searchParams.get("productId") ?? undefined;
  if (productId && !isUuid(productId)) return json({ error: "Unknown product." }, 400);
  const r = await getReviews(page, productId);
  if (!r) return json({ error: "Reviews are not available right now. Please try again in a minute." }, 503);
  return Response.json(r, { headers: { "Cache-Control": "public, max-age=60" } });
}
