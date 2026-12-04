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

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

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
