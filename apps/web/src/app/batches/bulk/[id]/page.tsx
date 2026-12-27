"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import api from "@/lib/api";
import {
  BulkSummary,
  PackUnit,
  bigQty,
  formatDate,
  formatDateTime,
  formatQty,
  getErrorMessage,
  formulationKey,
  sizeLabel,
  unitLabel,
} from "../../batch-utils";
import { BulkProgress } from "../../bulk-progress";
import RawMaterials from "../../raw-materials";
import NoSizes from "../../no-sizes";
import AddSize from "../../add-size";
import { StackTable } from "@bhini/ui";

interface Product {
  id: string;
  sku: string;
  productName: string;
  variantOrSize: string;
  category: string | null;
  isActive: boolean;
  packWeightValue: string | number | null;
  packWeightUnit: PackUnit | null;
}

interface Detail {
  bulk: {
    id: string;
    code: string;
    formulationName: string;
    unit: PackUnit;
    manufacturedAt: string;
    expiryDate: string;
    notes: string | null;
    createdBy: { id: string; fullName: string };
  };
  summary: BulkSummary;
  skus: {
    productId: string;
    sku: string;
    name: string;
    variant: string;
    packWeight: number | null;
    unitsPacked: number;
    currentStock: number;
    batchId: string;
    batchNumber: string;
  }[];
  runs: {
    id: string;
    packedAt: string;
    packedBy: { id: string; fullName: string };
    notes: string | null;
    lines: {
      sku: string;
      name: string;
      variant: string;
      units: number;
      packWeightValue: number;
      bulkConsumed: number;
    }[];
  }[];
  wastages: {
    id: string;
    quantity: number;
    reason: string;
    createdAt: string;
    recordedBy: { id: string; fullName: string };
  }[];
}

type PackRow = { key: number; productId: string; units: string };

const inputClass =
  "w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-grey-600";

let rowKey = 1;
const newRow = (): PackRow => ({ key: rowKey++, productId: "", units: "" });

export default function BulkBatchDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [detail, setDetail] = useState<Detail | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rows, setRows] = useState<PackRow[]>([newRow()]);
  const [notes, setNotes] = useState("");
  /** What the last packing added, shown until the next one. */
  const [packed, setPacked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [showWastage, setShowWastage] = useState(false);
  const [wastage, setWastage] = useState({ quantity: "", reason: "" });

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [d, p, me] = await Promise.all([
        api.get(`/bulk-batches/${id}`),
        api.get("/products", { params: { active: true } }),
        api.get("/users/me"),
      ]);
      setDetail(d.data?.data ?? null);
      setProducts(p.data?.data ?? []);
      setIsOwner(me.data?.data?.role === "ADMIN");
    } catch (err) {
      setError(getErrorMessage(err, "Could not load the bulk batch. Refresh the page and try again."));
    }
  }, [id]);

  useEffect(() => {
    async function run() {
      await load();
    }
    run();
  }, [load]);

  const unit = detail?.bulk.unit;
  const formulation = detail?.bulk.formulationName ?? "";
  const packable = useMemo(
    () =>
      products.filter(
        (p) =>
          p.isActive &&
          p.packWeightUnit === unit &&
          Number(p.packWeightValue ?? 0) > 0 &&
          // Only sizes of this formulation (same rule as the API guard).
          formulationKey(p.productName) === formulationKey(formulation),
      ),
    [products, unit, formulation],
  );
  // TASK-26: why nothing can be packed, in plain words, instead of an empty list.
  const sameName = products.filter((p) => formulationKey(p.productName) === formulationKey(formulation));
  const noWeight = sameName.filter((p) => !p.packWeightUnit || !(Number(p.packWeightValue ?? 0) > 0));
  const byId = useMemo(() => new Map(packable.map((p) => [p.id, p])), [packable]);

  const lineUse = rows.map((r) => {
    const p = byId.get(r.productId);
    const units = Number(r.units);
    const valid = Boolean(p) && Number.isInteger(units) && units >= 1;
    return valid ? Math.round(units * Number(p!.packWeightValue) * 100) / 100 : 0;
  });
  const total = Math.round(lineUse.reduce((s, x) => s + x, 0) * 100) / 100;
  const unpacked = detail?.summary.unpacked ?? 0;
  const remaining = Math.round((unpacked - total) * 100) / 100;
  const exceeds = total > unpacked;
  const rowsValid =
    rows.length > 0 &&
    rows.every((r) => {
      const units = Number(r.units);
      return byId.has(r.productId) && Number.isInteger(units) && units >= 1;
    }) &&
    new Set(rows.map((r) => r.productId)).size === rows.length;

  async function submitPack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rowsValid || exceeds) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/bulk-batches/${id}/pack`, {
        lines: rows.map((r) => ({ productId: r.productId, units: Number(r.units) })),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      setPacked(
        rows.map((r) => {
          const p = byId.get(r.productId)!;
          return `${r.units} × ${p.productName} ${sizeLabel(p)}, batch ${detail!.bulk.code}/${p.sku}, expiry ${formatDate(detail!.bulk.expiryDate)}`;
        }),
      );
      setRows([newRow()]);
      setNotes("");
      await load();
    } catch (err) {
      setError(getErrorMessage(err, "Packing failed."));
    } finally {
      setBusy(false);
    }
  }

  /** TASK-26: the batch was recorded under a name or unit no product has; point it at the right product. */
  async function fixProduct(name: string, newUnit: PackUnit) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.patch(`/bulk-batches/${id}`, { formulationName: name, unit: newUnit });
      setNotice(`This batch is now ${name}, in ${unitLabel(newUnit)}. Choose the sizes to pack.`);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, "Could not change the product."));
    } finally {
      setBusy(false);
    }
  }

  /** TASK-26: a size added on this screen is chosen in the first empty row. */
  async function sizeAdded(productId: string, label: string) {
    await load();
    setRows((all) => {
      const empty = all.findIndex((r) => !r.productId);
      return empty < 0 ? [...all, { ...newRow(), productId }] : all.map((r, i) => (i === empty ? { ...r, productId } : r));
    });
    setNotice(`${label} added. Type how many packets you filled.`);
  }

  async function submitWastage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/bulk-batches/${id}/wastage`, {
        quantity: Number(wastage.quantity),
        reason: wastage.reason,
      });
      setNotice(`Wastage of ${formatQty(Number(wastage.quantity), unit)} recorded.`);
      setWastage({ quantity: "", reason: "" });
      setShowWastage(false);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, "Could not record wastage."));
    } finally {
      setBusy(false);
    }
  }

  if (!detail) {
    return error ? (
      <div className="bh-error">{error}</div>
    ) : (
      <p className="text-sm text-grey-600">Loading…</p>
    );
  }

  const { bulk, summary } = detail;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Link href="/batches" className="text-sm font-medium text-grey-600 hover:text-ink">
        ← Batches
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-grey-600">Bulk batch</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
            {bulk.code} · {bulk.formulationName}
          </h1>
          <p className="mt-1 text-sm text-grey-600">
            Manufactured {formatDate(bulk.manufacturedAt)} · Expires {formatDate(bulk.expiryDate)} ·
            Recorded by {bulk.createdBy.fullName}
          </p>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={() => setShowWastage((v) => !v)}
            className="rounded-lg border border-sand-700 bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-sand-100"
          >
            Record wastage
          </button>
        )}
      </div>

      {error && (
        <div className="bh-error">{error}</div>
      )}
      {notice && (
        <div className="rounded-lg border border-leaf-200 bg-leaf-100 px-4 py-3 text-sm text-leaf-700">{notice}</div>
      )}

      {isOwner && showWastage && (
        <form onSubmit={submitWastage} className="grid gap-3 rounded-xl border border-sand-700 bg-sand-100/50 p-4 sm:grid-cols-[160px_1fr_auto]">
          <input required aria-label="Wastage quantity" type="number" min="0.01" step="0.01"
            placeholder={`Quantity (${unitLabel(unit)})`}
            value={wastage.quantity} onChange={(e) => setWastage({ ...wastage, quantity: e.target.value })}
            className={inputClass} />
          <input required aria-label="Wastage reason" placeholder="Reason" value={wastage.reason}
            onChange={(e) => setWastage({ ...wastage, reason: e.target.value })} className={inputClass} />
          <button type="submit" disabled={busy}
            className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            Save wastage
          </button>
        </form>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {(
          [
            ["Manufactured", summary.manufactured],
            ["Packed", summary.packed],
            ["Wasted", summary.wasted],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-grey-600">{label}</p>
            <p className="mt-2 text-xl font-bold text-ink">{formatQty(value, unit)}</p>
          </div>
        ))}
        <div className="rounded-xl border border-sand-200 bg-sand-100 p-5 shadow-sm sm:col-span-2" data-testid="unpacked-card">
          <p className="text-sm font-medium text-sand-700">Left to pack (not yet stock)</p>
          <p className="mt-1 text-3xl font-bold text-sand-700">{formatQty(summary.unpacked, unit)}</p>
          <div className="mt-3"><BulkProgress s={summary} /></div>
        </div>
      </section>

      <section id="pack" className="scroll-mt-20 rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-ink">Pack into packets</h2>
        <p className="mt-1 text-sm text-grey-600">
          Choose a size and type how many packets you filled. {bigQty(unpacked, unit)} is left to pack.
        </p>
        {packed.length > 0 && (
          <div role="status" data-testid="pack-result" className="mt-4 rounded-lg border border-leaf-200 bg-leaf-100 p-4 text-sm text-leaf-700">
            <p className="font-semibold">Added to stock:</p>
            <ul className="mt-1 space-y-1">
              {packed.map((line) => <li key={line}>{line}</li>)}
            </ul>
            <Link href={`/stock?q=${encodeURIComponent(bulk.code)}`}
              className="mt-3 inline-flex min-h-[44px] items-center rounded-lg bg-sand-500 px-4 font-semibold text-ink hover:bg-sand-700 hover:text-white">
              View in Stock
            </Link>
          </div>
        )}
        {packable.length === 0 && (
          <NoSizes
            formulation={formulation}
            unit={bulk.unit}
            quantity={formatQty(summary.manufactured, bulk.unit)}
            products={products}
            sameName={sameName}
            noWeight={noWeight}
            canFix={isOwner && detail.runs.length === 0}
            canAdd={isOwner}
            busy={busy}
            onFix={fixProduct}
          />
        )}
        {isOwner && (
          <AddSize
            formulation={sameName[0]?.productName ?? formulation}
            unit={bulk.unit}
            category={sameName[0]?.category ?? null}
            skus={products.map((p) => p.sku)}
            onAdded={sizeAdded}
          />
        )}
        {packable.length > 0 && <form onSubmit={submitPack} className="mt-4 space-y-3">
          {rows.map((row, index) => (
            <div key={row.key} className="grid gap-2 border-t border-line pt-3 first:border-0 first:pt-0 sm:grid-cols-[1fr_170px_auto]">
              <select aria-label={`Size ${index + 1}`} value={row.productId}
                onChange={(e) => setRows(rows.map((r) => (r.key === row.key ? { ...r, productId: e.target.value } : r)))}
                className={inputClass}>
                <option value="">Select size</option>
                {packable.map((p) => (
                  <option key={p.id} value={p.id}
                    disabled={rows.some((r) => r.key !== row.key && r.productId === p.id)}>
                    {p.productName} {sizeLabel(p)}
                  </option>
                ))}
              </select>
              <input aria-label={`Number of packets ${index + 1}`} type="number" min="1" step="1" inputMode="numeric" placeholder="How many packets"
                value={row.units}
                onChange={(e) => setRows(rows.map((r) => (r.key === row.key ? { ...r, units: e.target.value } : r)))}
                className={inputClass} />
              <button type="button" disabled={rows.length === 1}
                onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
                className="rounded-lg border border-line px-3 py-2 text-sm text-grey-700 disabled:opacity-40">
                Remove
              </button>
              {byId.has(row.productId) && (
                <p data-testid={`pack-preview-${index + 1}`} className="text-sm font-medium text-grey-700 sm:col-span-3">
                  {Number(row.units) || 0} packets × {formatQty(byId.get(row.productId)!.packWeightValue, unit)} ={" "}
                  {bigQty(lineUse[index], unit)} of {bigQty(unpacked, unit)}
                </p>
              )}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={rows.length >= 10} onClick={() => setRows([...rows, newRow()])}
              className="rounded-lg border border-line px-3 py-2 text-sm text-ink disabled:opacity-40">
              Pack another size
            </button>
            <input aria-label="Packing notes" placeholder="Notes (optional)" value={notes}
              onChange={(e) => setNotes(e.target.value)} className={`${inputClass} max-w-sm`} />
          </div>

          <p data-testid="pack-usage" className={`text-sm font-medium ${exceeds ? "font-semibold text-sand-700" : "text-ink"}`}>
            Uses {bigQty(total, unit)} · {exceeds ? "too much" : `${bigQty(remaining, unit)} left after packing`}
          </p>
          {exceeds && (
            <p role="alert" className="bh-error">
              This needs {bigQty(total, unit)}, but only {bigQty(unpacked, unit)} is left to pack. Type fewer packets.
            </p>
          )}

          <button type="submit" disabled={busy || !rowsValid || exceeds || total <= 0}
            className="min-h-[44px] w-full rounded-lg bg-sand-500 px-6 text-base font-semibold text-ink hover:bg-sand-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto">
            {busy ? "Packing…" : "Pack"}
          </button>
        </form>}
      </section>

      <RawMaterials bulkBatchId={id} />

      <section className="rounded-xl border border-line bg-white shadow-sm">
        <h2 className="border-b border-line px-4 py-3 font-semibold text-ink">Sizes packed from this batch (sellable stock)</h2>
        <StackTable><table className="w-full text-left text-sm">
          <thead className="bg-paper text-grey-700">
            <tr>
              <th className="px-4 py-3">Size</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">Stock batch</th>
              <th className="px-4 py-3 text-right">Units packed</th>
              <th className="px-4 py-3 text-right">Current stock</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {detail.skus.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-5 text-center text-grey-600">Nothing packed yet.</td></tr>
            )}
            {detail.skus.map((s) => (
              <tr key={s.batchId}>
                <td className="px-4 py-3 font-medium">
                  {s.name} {sizeLabel({ variantOrSize: s.variant, packWeightValue: s.packWeight, packWeightUnit: unit })}
                </td>
                <td className="px-4 py-3 text-grey-700">{s.sku}</td>
                <td className="px-4 py-3 text-grey-700">
                  <Link href={`/stock?q=${encodeURIComponent(s.batchNumber)}`} className="text-ink underline">{s.batchNumber}</Link>
                </td>
                <td className="px-4 py-3 text-right">{s.unitsPacked}</td>
                <td className="px-4 py-3 text-right font-semibold">{s.currentStock}</td>
              </tr>
            ))}
          </tbody>
        </table></StackTable>
      </section>

      <section className="rounded-xl border border-line bg-white shadow-sm">
        <h2 className="border-b border-line px-4 py-3 font-semibold text-ink">Packing history</h2>
        <StackTable><table className="w-full text-left text-sm">
          <thead className="bg-paper text-grey-700">
            <tr>
              <th className="px-4 py-3">Packed at</th>
              <th className="px-4 py-3">Packed by</th>
              <th className="px-4 py-3">Lines</th>
              <th className="px-4 py-3 text-right">Bulk used</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {detail.runs.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-5 text-center text-grey-600">No packing runs yet.</td></tr>
            )}
            {detail.runs.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(r.packedAt)}</td>
                <td className="px-4 py-3">{r.packedBy.fullName}</td>
                <td className="px-4 py-3">
                  {r.lines.map((l) => (
                    <div key={l.sku}>
                      {l.units} × {l.name} {l.variant} ({formatQty(l.bulkConsumed, unit)})
                    </div>
                  ))}
                  {r.notes && <div className="text-xs text-grey-600">{r.notes}</div>}
                </td>
                <td className="px-4 py-3 text-right font-medium">
                  {formatQty(r.lines.reduce((s, l) => s + l.bulkConsumed, 0), unit)}
                </td>
              </tr>
            ))}
          </tbody>
        </table></StackTable>
      </section>

      {detail.wastages.length > 0 && (
        <section className="rounded-xl border border-line bg-white shadow-sm">
          <h2 className="border-b border-line px-4 py-3 font-semibold text-ink">Wastage</h2>
          <StackTable><table className="w-full text-left text-sm">
            <tbody className="divide-y divide-line">
              {detail.wastages.map((w) => (
                <tr key={w.id}>
                  <td className="whitespace-nowrap px-4 py-3">{formatDateTime(w.createdAt)}</td>
                  <td className="px-4 py-3">{w.recordedBy.fullName}</td>
                  <td className="px-4 py-3">{w.reason}</td>
                  <td className="px-4 py-3 text-right font-medium">{formatQty(w.quantity, unit)}</td>
                </tr>
              ))}
            </tbody>
          </table></StackTable>
        </section>
      )}
    </div>
  );
}
