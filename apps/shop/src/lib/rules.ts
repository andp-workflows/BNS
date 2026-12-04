/** Pure rules shared by the browser (inline errors) and the bridge (the real check). */
import { delivery } from "../../content/shop.config.ts";
import type { BagLine, PayMethod } from "./types.ts";

export const LOW_STOCK = 6;
export const MAX_LINES = 30;
export const MAX_QTY = 99;

export function stockState(available: number): "in" | "low" | "out" {
  if (available <= 0) return "out";
  return available <= LOW_STOCK ? "low" : "in";
}

export function stockText(available: number) {
  const s = stockState(available);
  return s === "out" ? "Sold out" : s === "low" ? `Only ${available} left` : "In stock";
}

/** Exactly 10 digits after +91, starting 6–9 (the OPS phone rule). Spaces are allowed while typing. */
export function phoneDigits(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const d = raw.replace(/[\s-]/g, "");
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

export function pincodeDigits(raw: unknown): string | null {
  return typeof raw === "string" && /^\d{6}$/.test(raw.trim()) ? raw.trim() : null;
}

export function deliveryFor(raw: unknown): { ok: true; charge: number; label: string } | { ok: false; message: string } {
  const pin = pincodeDigits(raw);
  if (!pin) return { ok: false, message: "Enter a 6-digit pincode." };
  if (!delivery.prefixes.some((p) => pin.startsWith(p))) return { ok: false, message: delivery.notServed };
  return { ok: true, charge: delivery.charge, label: delivery.label };
}

export interface CheckoutForm {
  phone: string;
  name: string;
  address: string;
  pincode: string;
  city: string;
  method: PayMethod;
}
export type FieldErrors = Partial<Record<keyof CheckoutForm | "bag", string>>;

const text = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim() : "");

export function validateCheckout(raw: Partial<Record<keyof CheckoutForm, unknown>>): { ok: true; form: CheckoutForm } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const phone = phoneDigits(raw.phone);
  if (!phone) errors.phone = "Enter a 10-digit mobile number.";
  const name = text(raw.name);
  if (name.length < 2) errors.name = "Enter your full name.";
  else if (name.length > 100) errors.name = "Use at most 100 characters.";
  const address = text(raw.address);
  if (address.length < 8) errors.address = "Enter your full address.";
  else if (address.length > 200) errors.address = "Use at most 200 characters.";
  const city = text(raw.city);
  if (city.length < 2) errors.city = "Enter your city.";
  else if (city.length > 50) errors.city = "Use at most 50 characters.";
  const d = deliveryFor(raw.pincode);
  if (!d.ok) errors.pincode = d.message;
  const method = raw.method;
  if (method !== "UPI" && method !== "CARD" && method !== "NETBANKING") errors.method = "Choose how to pay.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, form: { phone: phone!, name, address, city, pincode: pincodeDigits(raw.pincode)!, method: method as PayMethod } };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/**
 * The bag from the browser: product ids and whole quantities only. Anything else the browser
 * sends (a price, a name) is dropped here and never reaches OPS.
 */
export function parseBag(raw: unknown): BagLine[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LINES) return null;
  const merged = new Map<string, number>();
  for (const l of raw) {
    const line = l as Record<string, unknown> | null;
    if (!line || !isUuid(line.productId)) return null;
    const q = line.quantity;
    if (typeof q !== "number" || !Number.isInteger(q) || q < 1 || q > MAX_QTY) return null;
    merged.set(line.productId, (merged.get(line.productId) ?? 0) + q);
  }
  return [...merged].map(([productId, quantity]) => ({ productId, quantity }));
}

/** Order number = the first 8 characters of the OPS order id, as OPS shows it. */
export const orderNumber = (id: string) => id.slice(0, 8).toUpperCase();
export function orderNumberKey(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const k = raw.trim().replace(/^#/, "").toLowerCase();
  return /^[0-9a-f]{8}$/.test(k) ? k : null;
}

