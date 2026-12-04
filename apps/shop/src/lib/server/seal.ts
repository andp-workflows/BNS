import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Cookie sealing (AES-256-GCM). Cookies are httpOnly AND sealed, so no OPS token can be read
 * from the page, from a script, or from the cookie value itself.
 */
const keyOf = (secret: string) => {
  if (!secret || secret.length < 32) throw new Error("SHOP_SESSION_SECRET must be at least 32 characters");
  return createHash("sha256").update(secret).digest();
};

export function seal(value: unknown, secret: string, ttlMs: number, now = Date.now()): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keyOf(secret), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ v: value, e: now + ttlMs }), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

export function unseal<T>(sealed: string | undefined, secret: string, now = Date.now()): T | null {
  const key = keyOf(secret);
  if (!sealed) return null;
  try {
    const raw = Buffer.from(sealed, "base64url");
    const d = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const { v, e } = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8"));
    return e > now ? (v as T) : null;
  } catch {
    return null;
  }
}
