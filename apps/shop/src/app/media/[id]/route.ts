import { isUuid } from "@/lib/rules";
import { opsBase } from "@/lib/server/app";

/**
 * TASK-23: website pictures (founders, gallery) stored in OPS, served from the shop's own origin (CSP 'self').
 * The bytes never change for an id, so the browser keeps them a year; the ETag answers revalidations with 304.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new Response("Not found", { status: 404 });
  const inm = req.headers.get("if-none-match");
  let res: Response;
  try {
    res = await fetch(`${opsBase()}/public/media/${id}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      headers: inm ? { "If-None-Match": inm } : {},
    });
  } catch {
    return new Response("Picture not available right now", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const pass = (h: Headers) => {
    for (const k of ["etag", "content-type", "content-length", "last-modified"]) {
      const v = res.headers.get(k);
      if (v) h.set(k, v);
    }
    h.set("Cache-Control", "public, max-age=31536000, immutable");
    h.set("X-Content-Type-Options", "nosniff");
    return h;
  };
  if (res.status === 304) return new Response(null, { status: 304, headers: pass(new Headers()) });
  if (!res.ok) return new Response("Not found", { status: res.status === 404 ? 404 : 502, headers: { "Cache-Control": "no-store" } });
  const type = res.headers.get("content-type") ?? "";
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return new Response("Not found", { status: 404 });
  return new Response(res.body, { status: 200, headers: pass(new Headers()) });
}
