"use client";

import ExportButtons from "@/components/export-buttons";
import { useCallback, useEffect, useState } from "react";
import { MarketLine, apiError, loadMarketLines } from "./market-lines";
import { StackTable, StatusPill } from "@bhini/ui";

/**
 * F7 day-close reconciliation per product batch. ANY remaining ≠ 0 is unaccounted.
 * Closing with unaccounted stock: Owner only, with a note (kept in the activity log).
 */
export default function DayClosePanel({
  marketDayId,
  status,
  isOwner,
  onClose,
  refreshKey,
}: {
  marketDayId: string;
  status: "DRAFT" | "LOCKED" | "CLOSED";
  isOwner: boolean;
  onClose: (note?: string) => Promise<void>;
  refreshKey?: number;
}) {
  const [lines, setLines] = useState<MarketLine[]>([]);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setLines(await loadMarketLines(marketDayId));
    } catch (err) {
      setError(apiError(err, "Unable to load the day-close."));
    }
  }, [marketDayId]);

  useEffect(() => {
    async function run() {
      await load();
    }
    run();
  }, [load, refreshKey]);

  const unaccounted = lines.filter((l) => l.unaccounted);

  async function close(withNote?: string) {
    setBusy(true);
    setError("");
    try {
      await onClose(withNote);
      setDialog(false);
      setNote("");
    } catch (err) {
      setError(apiError(err, "Could not close the day."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-testid="day-close-panel" className="mt-6 rounded-xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink">Day-close reconciliation</h3>
          <p className="mt-1 text-xs text-grey-600">
            Remaining = sent − sold − gift − sample − damage − returned. Anything other than 0 is unaccounted.
          </p>
        </div>
        <div className="flex gap-2">
          {isOwner && (
            <ExportButtons path={`/reports/export/day-close/${marketDayId}/csv`} baseName={`day-close-${marketDayId.slice(0, 8)}`} label="Day-close" />
          )}
          {status === "LOCKED" && (
            <button type="button" disabled={busy}
              onClick={() => (unaccounted.length ? setDialog(true) : void close())}
              className="rounded-lg bg-sand-500 px-3 py-1.5 text-xs font-semibold text-ink disabled:opacity-50">
              Close day
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="bh-error mt-3">{error}</p>
      )}

      {unaccounted.length > 0 && (
        <p className="mt-3 rounded-lg border border-sand-200 bg-sand-100 px-3 py-2 text-sm text-sand-700">
          {unaccounted.length} line{unaccounted.length === 1 ? "" : "s"} unaccounted. Record the missing sale, gift, sample,
          damage or return{status === "LOCKED" ? ", or the Owner can close with a note." : "."}
        </p>
      )}

      <div className="mt-3 overflow-x-auto">
        <StackTable><table className="w-full text-left text-sm">
          <thead className="bg-paper text-xs uppercase text-grey-600">
            <tr>
              <th className="px-3 py-2">Product</th>
              <th className="px-3 py-2">Batch</th>
              {["Sent", "Sold", "Pending", "Gift", "Sample", "Damage", "Returned", "Remaining"].map((h) => (
                <th key={h} className="px-3 py-2 text-right">{h}</th>
              ))}
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {lines.length === 0 && (
              <tr><td colSpan={11} className="px-3 py-4 text-center text-grey-600">No stock sent to this market.</td></tr>
            )}
            {lines.map((l) => (
              <tr key={l.batchId} className={l.unaccounted ? "bg-sand-100" : ""}>
                <td className="px-3 py-2">{l.productName} {l.variantOrSize}</td>
                <td className="px-3 py-2 text-grey-700">{l.batchNumber}</td>
                {[l.sent, l.sold, l.pending, l.gift, l.sample, l.damage, l.returned].map((v, i) => (
                  <td key={i} className="px-3 py-2 text-right">{v}</td>
                ))}
                <td className={`px-3 py-2 text-right font-semibold ${l.unaccounted ? "text-sand-700" : ""}`}>{l.remaining}</td>
                <td className="px-3 py-2">
                  {l.unaccounted ? (
                    <StatusPill tone="error" size="sm">Unaccounted</StatusPill>
                  ) : (
                    <StatusPill tone="success" size="sm">OK</StatusPill>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table></StackTable>
      </div>

      {dialog && (
        <div role="dialog" aria-label="Close market day" className="mt-4 rounded-xl border border-sand-200 bg-sand-100 p-4">
          {isOwner ? (
            <>
              <p className="text-sm font-semibold text-sand-700">Close with unaccounted stock</p>
              <ul className="mt-1 list-disc pl-5 text-sm text-sand-700">
                {unaccounted.map((l) => (
                  <li key={l.batchId}>{l.productName} {l.variantOrSize} · batch {l.batchNumber}: {l.remaining}</li>
                ))}
              </ul>
              <textarea aria-label="Close note" required rows={2} value={note} onChange={(e) => setNote(e.target.value)}
                placeholder="Required: why is this stock unaccounted? (kept in the activity log)"
                className="mt-3 w-full rounded-lg border border-sand-200 bg-white px-3 py-2 text-sm" />
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={busy || !note.trim()} onClick={() => void close(note.trim())}
                  className="rounded-lg bg-sand-700 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">
                  Close with note
                </button>
                <button type="button" onClick={() => setDialog(false)}
                  className="rounded-lg border border-sand-200 bg-white px-3 py-1.5 text-sm">Cancel</button>
              </div>
            </>
          ) : (
            <p className="text-sm text-sand-700">
              Stock is unaccounted, so only the Owner can close this day (with a note). Record the missing entries or ask the Owner.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
