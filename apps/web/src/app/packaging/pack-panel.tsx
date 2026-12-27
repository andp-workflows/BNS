"use client";

import { dmy } from "@bhini/ui";
import Link from "next/link";
import { useEffect, useState } from "react";

import api from "@/lib/api";

/**
 * TASK-13 WP-A: "Mark packed" — staff choose the batch and quantity for every
 * product of the order; stock leaves those batches when this is saved.
 * Batches are listed by expiry for reading only; nothing is pre-selected (D46).
 */
interface BatchOption {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  currentQuantity: number;
}
interface ProductOptions {
  productId: string;
  productName: string;
  variantOrSize: string;
  ordered: number;
  batches: BatchOption[];
}
interface Line {
  key: number;
  productId: string;
  batchId: string;
  quantity: string;
}

const day = (d: string) => dmy(d);

function errorText(err: unknown) {
  const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(m) ? m.join(", ") : m || "Could not save. Please try again.";
}

export default function PackPanel({
  packagingId,
  onDone,
  onCancel,
}: {
  packagingId: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [options, setOptions] = useState<ProductOptions[] | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    api
      .get(`/packagings/${packagingId}/batch-options`)
      .then((r) => {
        if (!live) return;
        const opts: ProductOptions[] = r.data?.data ?? [];
        setOptions(opts);
        setLines(opts.map((p, i) => ({ key: i, productId: p.productId, batchId: "", quantity: "" })));
      })
      .catch((e) => live && setError(errorText(e)));
    return () => {
      live = false;
    };
  }, [packagingId]);

  const update = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = (productId: string) =>
    setLines((ls) => [...ls, { key: Math.max(0, ...ls.map((l) => l.key)) + 1, productId, batchId: "", quantity: "" }]);
  const removeLine = (key: number) => setLines((ls) => ls.filter((l) => l.key !== key));

  const packedOf = (productId: string) =>
    lines.filter((l) => l.productId === productId).reduce((n, l) => n + (Number(l.quantity) || 0), 0);
  const complete =
    !!options &&
    options.length > 0 &&
    lines.every((l) => l.batchId && Number(l.quantity) > 0) &&
    options.every((p) => Number(packedOf(p.productId).toFixed(2)) === p.ordered);

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api.patch(`/packagings/${packagingId}/status`, {
        status: "PACKED",
        lines: lines.map((l) => ({ productId: l.productId, batchId: l.batchId, quantity: Number(l.quantity) })),
      });
      onDone();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-testid="pack-panel" className="mt-6 rounded-xl border border-leaf-200 bg-leaf-100/40 p-4 sm:p-5">
      <h3 className="text-sm font-semibold text-ink">Mark packed — choose batch and quantity</h3>
      <p className="mt-1 text-xs text-grey-700">
        Stock leaves the chosen batches when you save. Batches are listed by expiry date; pick the ones you actually packed.
      </p>
      {error && <p className="bh-error mt-3">{error}</p>}
      {!options ? (
        <p className="mt-3 text-sm text-grey-600">Loading batches…</p>
      ) : (
        <div className="mt-4 space-y-4">
          {options.map((p) => {
            const packed = Number(packedOf(p.productId).toFixed(2));
            const ok = packed === p.ordered;
            return (
              <div key={p.productId} className="rounded-lg border border-line bg-white p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-ink">
                    {p.productName} <span className="text-xs text-grey-600">{p.variantOrSize}</span>
                  </p>
                  <p className={`text-xs font-medium ${ok ? "text-leaf-700" : "text-sand-700"}`}>
                    Packed {packed} of {p.ordered}
                  </p>
                </div>
                {p.batches.length === 0 && (
                  <p className="bh-error mt-2">No batch of this product has stock that is still good. <Link href="/batches" className="font-semibold underline">Open Batches</Link> to pack more.</p>
                )}
                {lines
                  .filter((l) => l.productId === p.productId)
                  .map((l, idx) => (
                    <div key={l.key} className="mt-2 grid grid-cols-[1fr_5rem] gap-2 sm:grid-cols-[1fr_6rem_auto]">
                      <select
                        aria-label={`Batch for ${p.productName} ${p.variantOrSize}`}
                        value={l.batchId}
                        onChange={(e) => update(l.key, { batchId: e.target.value })}
                        className="min-w-0 rounded-lg border border-line bg-white px-2 py-2 text-sm"
                      >
                        <option value="">Choose batch</option>
                        {p.batches.map((b) => (
                          <option key={b.batchId} value={b.batchId}>
                            {b.batchNumber} · exp {day(b.expiryDate)} · {b.currentQuantity} in stock
                          </option>
                        ))}
                      </select>
                      <input
                        aria-label={`Quantity for ${p.productName} ${p.variantOrSize}`}
                        type="number"
                        min={0}
                        step="any"
                        inputMode="decimal"
                        value={l.quantity}
                        onChange={(e) => update(l.key, { quantity: e.target.value })}
                        placeholder="Qty"
                        className="min-w-0 rounded-lg border border-line px-2 py-2 text-sm"
                      />
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => removeLine(l.key)}
                          className="col-span-2 justify-self-start text-xs text-grey-700 underline sm:col-span-1"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                <button
                  type="button"
                  onClick={() => addLine(p.productId)}
                  className="mt-2 text-xs font-medium text-ink underline"
                >
                  + another batch
                </button>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!complete || busy}
              onClick={() => void save()}
              className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save as packed"}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-line bg-white px-4 py-2 text-sm text-ink"
            >
              Cancel
            </button>
          </div>
          {!complete && (
            <p className="text-xs text-grey-700">Save is enabled when every product has a batch and the quantities match the order.</p>
          )}
        </div>
      )}
    </section>
  );
}
