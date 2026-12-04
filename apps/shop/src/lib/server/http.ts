import "server-only";

import { allow, clientIp } from "./limit.ts";
import { OpsBusy, OpsError, OpsUnreachable } from "./ops.ts";

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** POST guard: same origin only, limited body, per-address limit. Returns the parsed body or a ready response. */
export async function guarded(req: Request, limit?: { name: string; perMinute: number }): Promise<{ body: Record<string, unknown>; ip: string } | Response> {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin) {
    let same = false;
    try {
      same = new URL(origin).host === host;
    } catch {
      /* not a URL */
    }
    if (!same) return json({ error: "Not allowed." }, 403);
  } else if (req.headers.get("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin") return json({ error: "Not allowed." }, 403);
  const ip = clientIp(req.headers);
  if (limit && (!allow(`${limit.name}:${ip}`, limit.perMinute) || !allow(`${limit.name}:all`, limit.perMinute * 20)))
    return json({ error: "Too many tries. Please wait a minute." }, 429);
  const text = await req.text();
  if (text.length > 20_000) return json({ error: "Too much data." }, 413);
  try {
    const body = text ? JSON.parse(text) : {};
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return { body, ip };
  } catch {
    return json({ error: "Could not read the request." }, 400);
  }
}

export const forwardIp = (ip: string) => (process.env.SHOP_FORWARD_CLIENT_IP === "1" && ip !== "local" ? ip : undefined);

/** Friendly words only: no OPS internals, no personal data. */
export function failure(e: unknown): Response {
  if (e instanceof OpsBusy) return json({ error: "We're busy right now. Please try again in a minute." }, 503);
  if (e instanceof OpsUnreachable) return json({ error: "We're restocking the shelves, try again in a minute." }, 503);
  if (e instanceof OpsError) return json({ error: "That didn't work. Please try again." }, 502);
  console.error("shop bridge error:", e instanceof Error ? e.message : "unknown");
  return json({ error: "Something went wrong. Please try again." }, 500);
}
