import "server-only";

import { completeSite, fallbackSite, type ReviewPage, type SiteContent } from "../site.ts";
import { opsBase } from "./app.ts";
import { opsCall } from "./ops.ts";

/**
 * TASK-23: website content from OPS (public, no login), kept 60 s. When OPS does not answer, the last good copy
 * is shown, or the config defaults if there is none yet; a failure is remembered 15 s so pages do not wait on
 * every request. Content never blocks a page for long: its own short timeout.
 */
/** 60 s; the e2e run sets SHOP_CONTENT_TTL_MS low so edits show at once. */
const ttlMs = () => Number(process.env.SHOP_CONTENT_TTL_MS) || 60_000;
const RETRY_MS = 15_000;
const retryMs = () => Math.min(RETRY_MS, ttlMs());
const timeoutMs = () => Math.min(Number(process.env.SHOP_CONTENT_TIMEOUT_MS) || 5000, 60_000);

type Entry = { value: SiteContent; until: number };
const g = globalThis as unknown as { __bhiniSite?: { entry: Entry | null; good: SiteContent | null; pending: Promise<SiteContent> | null } };
const box = () => (g.__bhiniSite ??= { entry: null, good: null, pending: null });

export async function getSiteContent(): Promise<SiteContent> {
  const s = box();
  if (s.entry && Date.now() < s.entry.until) return s.entry.value;
  s.pending ??= opsCall<SiteContent>(opsBase(), "GET", "/public/site-content", { timeoutMs: timeoutMs() })
    .then((got) => {
      const v = completeSite(got);
      s.good = v;
      s.entry = { value: v, until: Date.now() + ttlMs() };
      return v;
    })
    .catch(() => {
      const v = s.good ?? fallbackSite();
      s.entry = { value: v, until: Date.now() + retryMs() };
      return v;
    })
    .finally(() => {
      s.pending = null;
    });
  return s.pending;
}

/**
 * One page of visible reviews (20 a page), optionally of one product, kept like the content (60 s) so product
 * pages and the panel do not call OPS on every view. The last good page is used while OPS is busy or down;
 * null only when there is none.
 */
const reviewCache = new Map<string, { value: ReviewPage; until: number }>();
export async function getReviews(page = 1, productId?: string): Promise<ReviewPage | null> {
  const q = new URLSearchParams({ page: String(Math.max(1, Math.min(page, 500))) });
  if (productId) q.set("productId", productId);
  const key = q.toString();
  const hit = reviewCache.get(key);
  if (hit && Date.now() < hit.until) return hit.value;
  try {
    const value = await opsCall<ReviewPage>(opsBase(), "GET", `/public/reviews?${key}`, { timeoutMs: timeoutMs() });
    if (reviewCache.size > 500) reviewCache.clear();
    reviewCache.set(key, { value, until: Date.now() + ttlMs() });
    return value;
  } catch {
    return hit?.value ?? null;
  }
}
