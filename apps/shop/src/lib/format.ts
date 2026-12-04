const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** ₹ with Indian grouping; paise only when there are any. */
export function inr(n: number) {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}`;
}

/** OPS requires an expiry on every batch; a year of 2090 or later means "does not expire" (D75). */
export function bestBeforeText(iso: string | null): string {
  if (!iso) return "";
  const year = Number(iso.slice(0, 4));
  if (year >= 2090) return "No expiry";
  return `Best before ${MON[Number(iso.slice(5, 7)) - 1]} ${year}`;
}

/** Calendar date (YYYY-MM-DD) of an OPS timestamp. Expiries are stored as UTC midnight. */
export const isoDay = (v: string) => v.slice(0, 10);

/** Today in India. */
export function todayIst(now = Date.now()) {
  return new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);
}

export function placedText(iso: string) {
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600_000);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;
