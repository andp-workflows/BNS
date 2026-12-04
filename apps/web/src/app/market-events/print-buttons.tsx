"use client";

import { useState } from "react";
import api from "@/lib/api";

const SHEETS = [
  ["market-day", "Market day sheet"],
  ["packing", "Packing sheet"],
  ["day-close", "Day-close sheet"],
] as const;

/** TASK-11 D3: print sheets for a market day (open to Staff: market prep and packing). */
export default function PrintButtons({ marketDayId }: { marketDayId: string }) {
  const [error, setError] = useState("");

  async function open(type: (typeof SHEETS)[number][0]) {
    setError("");
    try {
      const res = await api.get(`/reports/print/${type}/${marketDayId}`, { responseType: "blob" });
      const url = URL.createObjectURL(new Blob([res.data as BlobPart], { type: "text/html" }));
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setError("Could not open the sheet.");
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Print sheets">
      <span className="text-xs font-medium text-grey-600">Print:</span>
      {SHEETS.map(([type, label]) => (
        <button key={type} type="button" onClick={() => void open(type)}
          className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper">
          {label}
        </button>
      ))}
      {error && <span role="alert" className="bh-error w-full">{error}</span>}
    </div>
  );
}
