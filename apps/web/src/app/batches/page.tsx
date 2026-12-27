"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import {
  BulkSummary,
  PackUnit,
  formatDate,
  formatQty,
  formulationKey,
  getErrorMessage,
  sizeLabel,
  suggestBatchCode,
  unitLabel,
} from "./batch-utils";
import { BulkProgress } from "./bulk-progress";
import LotProduction from "./lot-production";
import BatchCard from "./batch-card";
import { packFamilies } from "./no-sizes";
import { StackTable, StatusPill } from "@bhini/ui";

interface Product {
  id: string;
  sku: string;
  productName: string;
  variantOrSize: string;
  isActive: boolean;
  packWeightValue: string | number | null;
  packWeightUnit: PackUnit | null;
}

interface Batch {
  id: string;
  productId: string;
  batchNumber: string;
  expiryDate: string | null;
  currentQuantity: number | string;
  createdAt?: string;
  bulkBatch?: { id: string; code: string } | null;
}

interface BulkRow {
  id: string;
  code: string;
  formulationName: string;
  unit: PackUnit;
  manufacturedAt: string;
  expiryDate: string;
  summary: BulkSummary;
}

type Tab = "manufacturing" | "lots";

const inputClass =
  "w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-grey-600";
const labelClass = "mb-1.5 block text-sm font-medium text-ink";

const emptyBulk = {
  formulationName: "",
  unit: "G" as PackUnit,
  manufacturedQuantity: "",
  manufacturedAt: new Date().toISOString().slice(0, 10),
  expiryDate: "",
  notes: "",
};

const emptyLot = {
  productId: "",
  batchNumber: "",
  expiryDate: "",
  plannedQuantity: "",
};

export default function BatchesPage() {
  const [tab, setTab] = useState<Tab>("manufacturing");
  const [batches, setBatches] = useState<Batch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [meId, setMeId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showBulkForm, setShowBulkForm] = useState(false);
  const [bulkForm, setBulkForm] = useState(emptyBulk);
  const [showLotForm, setShowLotForm] = useState(false);
  const [lotForm, setLotForm] = useState(emptyLot);
  /** null = the suggested code is used until she types her own. */
  const [ownCode, setOwnCode] = useState<string | null>(null);
  const [allBulks, setAllBulks] = useState<BulkRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<"open" | "all">("all");
  const [productionLot, setProductionLot] = useState<Batch | null>(null);
  const [cardLot, setCardLot] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [b, l, p, me] = await Promise.all([
        api.get("/bulk-batches", { params: { status: "all" } }),
        api.get("/batches"),
        api.get("/products"),
        api.get("/users/me"),
      ]);
      setAllBulks(b.data?.data ?? []);
      setBatches(l.data?.data ?? []);
      setProducts(p.data?.data ?? []);
      setMeId(me.data?.data?.id ?? "");
    } catch (err) {
      setError(getErrorMessage(err, "Could not load batches. Refresh the page and try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    async function run() {
      await load();
    }
    run();
  }, [load]);

  async function createBulk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      await api.post("/bulk-batches", {
        code,
        formulationName: bulkForm.formulationName,
        unit: bulkForm.unit,
        manufacturedQuantity: Number(bulkForm.manufacturedQuantity),
        manufacturedAt: bulkForm.manufacturedAt,
        expiryDate: bulkForm.expiryDate,
        ...(bulkForm.notes.trim() ? { notes: bulkForm.notes.trim() } : {}),
      });
      setSuccess(`Bulk batch ${code.trim().toUpperCase()} recorded.`);
      setBulkForm(emptyBulk);
      setOwnCode(null);
      setShowBulkForm(false);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, "Could not create the bulk batch."));
    } finally {
      setSaving(false);
    }
  }

  async function createLot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      await api.post("/batches", {
        productId: lotForm.productId,
        batchNumber: lotForm.batchNumber.trim(),
        expiryDate: lotForm.expiryDate,
        plannedQuantity: Number(lotForm.plannedQuantity),
        batchOwnerId: meId,
      });
      setSuccess("Stock batch created.");
      setLotForm(emptyLot);
      setShowLotForm(false);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, "Could not create the stock batch."));
    } finally {
      setSaving(false);
    }
  }

  const bulks = allBulks.filter((b) => filter === "all" || b.summary.unpacked > 0);
  // TASK-26: a bulk batch can only be packed into products with the same name and unit. Say so while typing.
  const families = packFamilies(products.filter((p) => p.isActive));
  const typed = formulationKey(bulkForm.formulationName);
  const code =
    ownCode ??
    suggestBatchCode(
      bulkForm.formulationName,
      products.find((p) => formulationKey(p.productName) === typed)?.sku,
      allBulks,
      bulkForm.manufacturedAt,
    );
  const named = families.filter((f) => formulationKey(f.name) === typed);
  const packsInto = named.find((f) => f.unit === bulkForm.unit);

  const productById = new Map(products.map((p) => [p.id, p]));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <p className="text-sm font-medium text-grey-600">Operations</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Batches
        </h1>
        <p className="mt-2 text-sm text-grey-600">
          Make a bulk batch, pack it into packets, and see the stock of every batch.
        </p>
      </div>

      <div role="tablist" className="flex gap-1 border-b border-line">
        {(
          [
            ["manufacturing", "Manufacturing"],
            ["lots", "Stock batches"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium ${
              tab === key
                ? "border-ink text-ink"
                : "border-transparent text-grey-600 hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="bh-error">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-leaf-200 bg-leaf-100 px-4 py-3 text-sm text-leaf-700">
          {success}
        </div>
      )}

      {tab === "manufacturing" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2 text-sm">
              {(["all", "open"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-full border px-3 py-1 ${
                    filter === f
                      ? "border-ink bg-leaf-700 text-white"
                      : "border-line text-grey-700"
                  }`}
                >
                  {f === "all" ? "All" : "Open (unpacked left)"}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowBulkForm((v) => !v)}
              className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white"
            >
              {showBulkForm ? "Close form" : "New bulk batch"}
            </button>
          </div>

          {showBulkForm && (
            <section className="rounded-xl border border-line bg-white p-6 shadow-sm">
              <h2 className="font-semibold text-ink">New bulk batch</h2>
              <p className="mt-1 text-sm text-grey-600">
                Record what was manufactured. It is not sellable stock until it is packed.
              </p>
              <form onSubmit={createBulk} className="mt-5 grid gap-4 md:grid-cols-3">
                <div>
                  <label htmlFor="bulk-code" className={labelClass}>Batch code</label>
                  <input id="bulk-code" required value={code} aria-describedby="bulk-code-help"
                    onChange={(e) => setOwnCode(e.target.value)}
                    className={`${inputClass} uppercase`} placeholder="AN2-26" />
                  <p id="bulk-code-help" className="mt-1.5 text-xs text-grey-700">
                    Batch code, e.g. AN2-26 (short name + batch number - year). You can change it.
                  </p>
                </div>
                <div>
                  <label htmlFor="bulk-formulation" className={labelClass}>Product name</label>
                  <input id="bulk-formulation" required list="bulk-products" autoComplete="off"
                    aria-describedby="bulk-formulation-help" value={bulkForm.formulationName}
                    onChange={(e) => {
                      const name = e.target.value;
                      const only = families.filter((f) => formulationKey(f.name) === formulationKey(name));
                      // The product decides the unit when all its sizes use one.
                      setBulkForm({ ...bulkForm, formulationName: name, ...(only.length === 1 ? { unit: only[0].unit } : {}) });
                    }}
                    className={inputClass} placeholder="Hair Oil" />
                  <datalist id="bulk-products">
                    {[...new Set(families.map((f) => f.name))].map((name) => <option key={name} value={name} />)}
                  </datalist>
                  <p id="bulk-formulation-help" data-testid="bulk-formulation-help" className="mt-1.5 text-xs text-grey-700">
                    {!typed
                      ? "Choose the product name from the list, so the batch can be packed into its sizes."
                      : packsInto
                        ? `Can be packed into: ${packsInto.sizes.join(", ")}.`
                        : named.length > 0
                          ? `${named[0].name} sizes are in ${unitLabel(named[0].unit)}. Choose the same unit, or it cannot be packed.`
                          : "No active product with this name has a pack weight. You can save the batch, but it cannot be packed until the sizes are added in Products."}
                  </p>
                </div>
                <div className="grid grid-cols-[1fr_auto] gap-2">
                  <div>
                    <label htmlFor="bulk-qty" className={labelClass}>Manufactured quantity</label>
                    <input id="bulk-qty" required type="number" min="0.01" step="0.01"
                      value={bulkForm.manufacturedQuantity}
                      onChange={(e) => setBulkForm({ ...bulkForm, manufacturedQuantity: e.target.value })}
                      className={inputClass} placeholder="10000" />
                  </div>
                  <div>
                    <label htmlFor="bulk-unit" className={labelClass}>Unit</label>
                    <select id="bulk-unit" value={bulkForm.unit}
                      onChange={(e) => setBulkForm({ ...bulkForm, unit: e.target.value as PackUnit })}
                      className={inputClass}>
                      <option value="G">g</option>
                      <option value="ML">ml</option>
                      <option value="PCS">pcs</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="bulk-made" className={labelClass}>Manufactured on</label>
                  <input id="bulk-made" required type="date" value={bulkForm.manufacturedAt}
                    onChange={(e) => setBulkForm({ ...bulkForm, manufacturedAt: e.target.value })}
                    className={inputClass} />
                </div>
                <div>
                  <label htmlFor="bulk-expiry" className={labelClass}>Expiry date</label>
                  <input id="bulk-expiry" required type="date" value={bulkForm.expiryDate}
                    onChange={(e) => setBulkForm({ ...bulkForm, expiryDate: e.target.value })}
                    className={inputClass} />
                </div>
                <div>
                  <label htmlFor="bulk-notes" className={labelClass}>Notes</label>
                  <input id="bulk-notes" value={bulkForm.notes}
                    onChange={(e) => setBulkForm({ ...bulkForm, notes: e.target.value })}
                    className={inputClass} placeholder="Optional" />
                </div>
                <div className="flex gap-2 md:col-span-3">
                  <button type="submit" disabled={saving}
                    className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink hover:bg-sand-700 hover:text-white disabled:opacity-50">
                    {saving ? "Saving…" : "Create bulk batch"}
                  </button>
                  <button type="button" onClick={() => setShowBulkForm(false)}
                    className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink">
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="overflow-x-auto rounded-xl border border-line bg-white shadow-sm">
            <StackTable><table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-paper text-grey-700">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Manufactured</th>
                  <th className="px-4 py-3">Packed</th>
                  <th className="px-4 py-3">Wasted</th>
                  <th className="px-4 py-3">Unpacked</th>
                  <th className="w-48 px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Next step</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {loading && (
                  <tr><td colSpan={10} className="px-4 py-6 text-center text-grey-600">Loading…</td></tr>
                )}
                {!loading && bulks.length === 0 && (
                  <tr><td colSpan={10} className="px-4 py-6 text-center text-grey-600">No bulk batches yet.</td></tr>
                )}
                {bulks.map((b) => (
                  <tr key={b.id} className="hover:bg-paper">
                    <td className="px-4 py-3 font-medium">
                      <Link href={`/batches/bulk/${b.id}`} className="text-ink underline-offset-2 hover:underline">
                        {b.code}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{b.formulationName}</td>
                    <td className="px-4 py-3">{formatQty(b.summary.manufactured, b.unit)}</td>
                    <td className="px-4 py-3">{formatQty(b.summary.packed, b.unit)}</td>
                    <td className="px-4 py-3">{formatQty(b.summary.wasted, b.unit)}</td>
                    <td className="px-4 py-3 font-semibold">{formatQty(b.summary.unpacked, b.unit)}</td>
                    <td className="px-4 py-3"><BulkProgress s={b.summary} /></td>
                    <td className="whitespace-nowrap px-4 py-3">{formatDate(b.expiryDate)}</td>
                    <td className="px-4 py-3">
                      {b.summary.unpacked > 0 ? (
                        <StatusPill tone="warning" size="sm">Open</StatusPill>
                      ) : (
                        <StatusPill tone="success" size="sm">Fully packed</StatusPill>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Link
                        href={b.summary.unpacked > 0 ? `/batches/bulk/${b.id}#pack` : `/stock?q=${encodeURIComponent(b.code)}`}
                        className="inline-flex min-h-[44px] items-center rounded-lg border border-line bg-white px-3 text-sm font-semibold text-ink hover:bg-paper"
                      >
                        {b.summary.unpacked > 0 ? "Pack into packets" : "View in Stock"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></StackTable>
            <p className="border-t border-line px-4 py-2 text-xs text-grey-600">
              <span className="mr-1 inline-block h-2 w-2 rounded-full bg-leaf-700" />packed
              <span className="ml-3 mr-1 inline-block h-2 w-2 rounded-full bg-ink" />wasted
              <span className="ml-3 mr-1 inline-block h-2 w-2 rounded-full bg-sand-200" />unpacked (not stock)
            </p>
          </section>
        </>
      )}

      {tab === "lots" && (
        <>
          <div className="flex justify-between gap-3">
            <p className="text-sm text-grey-600">
              Batches you can sell from. Those packed from a bulk batch link back to it. Use a new
              stock batch only for bought-in goods.
            </p>
            <button type="button" onClick={() => setShowLotForm((v) => !v)}
              className="shrink-0 rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-paper">
              {showLotForm ? "Close form" : "New stock batch"}
            </button>
          </div>

          {showLotForm && (
            <section className="rounded-xl border border-line bg-white p-6 shadow-sm">
              <form onSubmit={createLot} className="grid gap-4 md:grid-cols-4">
                <select required aria-label="Product" value={lotForm.productId}
                  onChange={(e) => setLotForm({ ...lotForm, productId: e.target.value })} className={inputClass}>
                  <option value="">Select product</option>
                  {products.filter((p) => p.isActive).map((p) => (
                    <option key={p.id} value={p.id}>{p.productName} {p.variantOrSize} ({p.sku})</option>
                  ))}
                </select>
                <input required aria-label="Batch number" placeholder="Batch number" value={lotForm.batchNumber}
                  onChange={(e) => setLotForm({ ...lotForm, batchNumber: e.target.value })} className={inputClass} />
                <input required aria-label="Expiry date" type="date" value={lotForm.expiryDate}
                  onChange={(e) => setLotForm({ ...lotForm, expiryDate: e.target.value })} className={inputClass} />
                <input required aria-label="Planned quantity" type="number" min="1" placeholder="Planned quantity"
                  value={lotForm.plannedQuantity}
                  onChange={(e) => setLotForm({ ...lotForm, plannedQuantity: e.target.value })} className={inputClass} />
                <div className="md:col-span-4">
                  <button type="submit" disabled={saving || !meId}
                    className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-medium text-ink disabled:opacity-50">
                    Create stock batch
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="overflow-x-auto rounded-xl border border-line bg-white shadow-sm">
            <StackTable><table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-paper text-grey-700">
                <tr>
                  <th className="px-4 py-3">Batch number</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3 text-right">Current stock (units)</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {batches.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-6 text-center text-grey-600">No stock batches yet.</td></tr>
                )}
                {batches.map((b) => {
                  const p = productById.get(b.productId);
                  return (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-medium text-ink">{b.batchNumber}</td>
                      <td className="px-4 py-3">{p ? `${p.productName} ${sizeLabel(p)}` : "—"}</td>
                      <td className="px-4 py-3">
                        {b.bulkBatch ? (
                          <Link href={`/batches/bulk/${b.bulkBatch.id}`} className="text-ink underline">
                            From bulk {b.bulkBatch.code}
                          </Link>
                        ) : (
                          <span className="text-grey-600">Direct</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{formatDate(b.expiryDate)}</td>
                      <td className="px-4 py-3 text-right font-semibold">{Number(b.currentQuantity)}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setCardLot(cardLot === b.id ? null : b.id)}
                          className="mb-1 mr-2 rounded-lg border border-line px-3 py-1 text-xs font-medium text-ink hover:bg-paper"
                        >
                          {cardLot === b.id ? "Close card" : "Batch card"}
                        </button>
                        {b.bulkBatch ? (
                          <span className="text-xs text-grey-600">Pack in bulk {b.bulkBatch.code}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setProductionLot(productionLot?.id === b.id ? null : b)}
                            className="rounded-lg border border-line px-3 py-1 text-xs font-medium text-ink hover:bg-paper"
                          >
                            {productionLot?.id === b.id ? "Close" : "Production entry / Pack"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></StackTable>
          </section>

          {cardLot && <BatchCard key={cardLot} batchId={cardLot} />}

          {productionLot && (
            <LotProduction
              key={productionLot.id}
              batchId={productionLot.id}
              batchNumber={productionLot.batchNumber}
              onChanged={load}
            />
          )}
        </>
      )}
    </div>
  );
}
