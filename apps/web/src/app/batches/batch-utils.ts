import { dmy, dmyTime } from "@bhini/ui";
export type PackUnit = "G" | "ML" | "PCS";

export interface BulkSummary {
  manufactured: number;
  packed: number;
  wasted: number;
  unpacked: number;
  unit: PackUnit;
}

export function unitLabel(unit: PackUnit | string | null | undefined) {
  if (!unit) return "";
  const u = String(unit).toLowerCase();
  return u === "pcs" ? "pcs" : u;
}

export function formatQty(
  value: number | string | null | undefined,
  unit: PackUnit | string | null | undefined,
) {
  const n = Number(value ?? 0);
  const text = (Number.isFinite(n) ? n : 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
    useGrouping: false,
  });
  const u = unitLabel(unit);
  return u ? `${text} ${u}` : text;
}

/** 3000 g reads as 3 kg, 1500 ml as 1.5 L. */
export function bigQty(value: number, unit: PackUnit | string | null | undefined) {
  if (value >= 1000 && unit === "G") return `${formatQty(value / 1000, null)} kg`;
  if (value >= 1000 && unit === "ML") return `${formatQty(value / 1000, null)} L`;
  return formatQty(value, unit);
}

interface Sized {
  variantOrSize?: string | null;
  packWeightValue?: string | number | null;
  packWeightUnit?: PackUnit | null;
}

/** "Small (25 g)", or "25 g" when the size name already says it. */
export function sizeLabel(p: Sized) {
  const name = (p.variantOrSize ?? "").trim();
  if (!p.packWeightUnit || !(Number(p.packWeightValue ?? 0) > 0)) return name;
  const weight = formatQty(p.packWeightValue, p.packWeightUnit);
  const key = (s: string) => s.toLowerCase().replace(/\s+/g, "");
  return key(name).includes(key(weight)) ? name : `${name} (${weight})`.trim();
}

/**
 * TASK-27 (R9): "AN2-26" = short name + batch number - year. The short name comes from the last
 * batch of this product, else from its SKU, else from the initials. Only a suggestion.
 */
export function suggestBatchCode(
  name: string,
  sku: string | undefined,
  batches: { code: string; formulationName: string }[],
  madeOn: string,
) {
  if (!name.trim()) return "";
  const year = (madeOn || new Date().toISOString()).slice(2, 4);
  const mine = batches.filter((x) => formulationKey(x.formulationName) === formulationKey(name));
  const short =
    mine.map((x) => /^([A-Z]+)\d+-\d\d/.exec(x.code)?.[1]).find(Boolean) ??
    (/^[A-Z]{2,4}(?=\d|-|$)/.exec(sku ?? "")?.[0] ||
      name.split(/\s+/).map((w) => w[0] ?? "").join("").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3));
  const used = batches
    .map((x) => new RegExp(`^${short}(\\d+)-${year}`).exec(x.code)?.[1])
    .filter(Boolean)
    .map(Number);
  return `${short}${Math.max(0, ...used) + 1}-${year}`;
}

export const formatDate = (value: string | null | undefined) => dmy(value);
export const formatDateTime = (value: string | null | undefined) => dmyTime(value);

export function getErrorMessage(error: unknown, fallback = "Something went wrong.") {
  const message = (
    error as { response?: { data?: { message?: string | string[] } } }
  )?.response?.data?.message;
  if (Array.isArray(message)) return message.join(", ");
  return message || fallback;
}

export const pct = (part: number, whole: number) =>
  whole > 0 ? Math.max(0, Math.min(100, (part / whole) * 100)) : 0;

/** Lowercase, trim, collapse spaces — same rule as the API formulation guard. */
export const formulationKey = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLowerCase();
