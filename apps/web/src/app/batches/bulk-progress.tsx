import { BulkSummary, formatQty, pct } from "./batch-utils";

/** Stacked bar: packed (green), wasted (red), unpacked (amber, not stock). */
export function BulkProgress({ s }: { s: BulkSummary }) {
  return (
    <div
      className="flex h-2.5 w-full overflow-hidden rounded-full bg-paper"
      role="img"
      aria-label={`Packed ${formatQty(s.packed, s.unit)}, wasted ${formatQty(s.wasted, s.unit)}, unpacked ${formatQty(s.unpacked, s.unit)}`}
    >
      <div className="bg-leaf-700" style={{ width: `${pct(s.packed, s.manufactured)}%` }} />
      <div className="bg-ink" style={{ width: `${pct(s.wasted, s.manufactured)}%` }} />
      <div className="bg-sand-200" style={{ width: `${pct(s.unpacked, s.manufactured)}%` }} />
    </div>
  );
}
