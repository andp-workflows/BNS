"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { formatDateTime, getErrorMessage } from "./batch-utils";
import { StackTable } from "@bhini/ui";

interface Production {
  id: string;
  manufacturedQuantity: string | number;
  packedQuantity: string | number;
  notes: string | null;
  createdAt: string;
}

const inputClass =
  "rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-grey-600";

/**
 * Production entries + partial packing for a stock lot WITHOUT a bulk batch.
 * Uses the existing endpoints: GET/POST /batches/:id/production and
 * POST /batches/:id/production/:productionId/pack. Packing adds to the lot's stock.
 */
export default function LotProduction({
  batchId,
  batchNumber,
  onChanged,
}: {
  batchId: string;
  batchNumber: string;
  onChanged: () => void;
}) {
  const [rows, setRows] = useState<Production[]>([]);
  const [qty, setQty] = useState("");
  const [notes, setNotes] = useState("");
  const [packQty, setPackQty] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/batches/${batchId}/production`);
      setRows(res.data?.data ?? []);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load production entries. Refresh the page and try again."));
    }
  }, [batchId]);

  useEffect(() => {
    async function run() {
      await load();
    }
    run();
  }, [load]);

  async function addProduction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/batches/${batchId}/production`, {
        manufacturedQuantity: Number(qty),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      setNotice(`Production entry of ${Number(qty)} recorded (not stock until packed).`);
      setQty("");
      setNotes("");
      await load();
    } catch (err) {
      setError(getErrorMessage(err, "Could not record production."));
    } finally {
      setBusy(false);
    }
  }

  async function pack(productionId: string) {
    const amount = Number(packQty[productionId]);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/batches/${batchId}/production/${productionId}/pack`, {
        packedQuantity: amount,
      });
      setNotice(`Packed ${amount} into stock.`);
      setPackQty({ ...packQty, [productionId]: "" });
      await load();
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err, "Could not pack."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      data-testid="lot-production"
      className="space-y-4 rounded-xl border border-line bg-white p-5 shadow-sm"
    >
      <h2 className="font-semibold text-ink">Production &amp; packing — {batchNumber}</h2>
      {error && (
        <p role="alert" className="bh-error">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-lg border border-leaf-200 bg-leaf-100 px-3 py-2 text-sm text-leaf-700">{notice}</p>
      )}

      <form onSubmit={addProduction} className="flex flex-wrap items-end gap-2">
        <input required aria-label="Production quantity" type="number" min="0.01" step="0.01"
          placeholder="Quantity produced" value={qty} onChange={(e) => setQty(e.target.value)} className={inputClass} />
        <input aria-label="Production notes" placeholder="Notes (optional)" value={notes}
          onChange={(e) => setNotes(e.target.value)} className={inputClass} />
        <button type="submit" disabled={busy}
          className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink disabled:opacity-50">
          Production entry
        </button>
      </form>

      <StackTable><table className="w-full text-left text-sm">
        <thead className="bg-paper text-grey-700">
          <tr>
            <th className="px-3 py-2">Recorded</th>
            <th className="px-3 py-2 text-right">Produced</th>
            <th className="px-3 py-2 text-right">Packed</th>
            <th className="px-3 py-2 text-right">Remaining unpacked</th>
            <th className="px-3 py-2">Pack</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.length === 0 && (
            <tr><td colSpan={5} className="px-3 py-4 text-center text-grey-600">No production entries.</td></tr>
          )}
          {rows.map((r) => {
            const remaining = Number(r.manufacturedQuantity) - Number(r.packedQuantity);
            const amount = Number(packQty[r.id]);
            const tooMuch = amount > remaining;
            return (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-3 py-2">{formatDateTime(r.createdAt)}</td>
                <td className="px-3 py-2 text-right">{Number(r.manufacturedQuantity)}</td>
                <td className="px-3 py-2 text-right">{Number(r.packedQuantity)}</td>
                <td className="px-3 py-2 text-right font-semibold">{remaining}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <input aria-label={`Pack quantity ${r.id}`} type="number" min="0.01" step="0.01"
                      value={packQty[r.id] ?? ""} disabled={remaining <= 0}
                      onChange={(e) => setPackQty({ ...packQty, [r.id]: e.target.value })}
                      className={`${inputClass} w-24`} />
                    <button type="button" onClick={() => pack(r.id)}
                      disabled={busy || remaining <= 0 || !(amount > 0) || tooMuch}
                      className="rounded-lg border border-line px-3 py-1.5 text-sm disabled:opacity-40">
                      Pack
                    </button>
                    {tooMuch && <span className="text-xs font-semibold text-sand-700">only {remaining} left</span>}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table></StackTable>
    </section>
  );
}
