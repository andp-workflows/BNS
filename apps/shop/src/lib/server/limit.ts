/** In-memory fixed-window rate limit (one shop process). Keys are IPs; nothing is logged or stored. */
const shared = globalThis as unknown as { __bhiniLimits?: Map<string, { n: number; until: number }> };
const windows = (shared.__bhiniLimits ??= new Map());

export function allow(key: string, limit: number, windowMs = 60_000, now = Date.now()): boolean {
  if (windows.size > 5000) for (const [k, w] of windows) if (w.until <= now) windows.delete(k);
  const w = windows.get(key);
  if (!w || w.until <= now) {
    windows.set(key, { n: 1, until: now + windowMs });
    return true;
  }
  w.n++;
  return w.n <= limit;
}

/**
 * The client address. `next start` sets X-Forwarded-For to the socket address; a reverse proxy
 * appends the real one, so the last entry is the one our own side wrote.
 */
export function clientIp(headers: Headers): string {
  const xff = headers.get("x-forwarded-for");
  return xff?.split(",").pop()?.trim() || headers.get("x-real-ip") || "local";
}
