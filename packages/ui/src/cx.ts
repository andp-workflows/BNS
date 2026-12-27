/** Joins class names, skipping falsy values. */
export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/** ₹ with Indian grouping, two decimals (the OPS money format). */
export function rupees(value: number | string | null | undefined, decimals = 2) {
  const n = Number(value ?? 0);
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

type When = string | number | Date | null | undefined;
const DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" });
const valid = (v: When) => (v === null || v === undefined || v === "" || Number.isNaN(new Date(v).getTime()) ? null : new Date(v));

/** Every date people read: dd-mm-yyyy in India's time (TASK-29). */
export function dmy(value: When, empty = "—") {
  const d = valid(value);
  return d ? DAY.format(d).replace(/\//g, "-") : empty;
}
/** "27-12-2026, 4:05 pm" in India's time. */
export function dmyTime(value: When, empty = "—") {
  const d = valid(value);
  return d ? `${dmy(d)}, ${d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).toLowerCase()}` : empty;
}
/** "Sat 02-01-2027" */
export function dayDmy(value: When) {
  const d = valid(value);
  return d ? `${d.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", weekday: "short" })} ${dmy(d)}` : "—";
}
