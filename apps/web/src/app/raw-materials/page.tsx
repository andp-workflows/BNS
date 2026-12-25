"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StackTable } from "@bhini/ui";

import api from "@/lib/api";
import { downloadExport } from "@/lib/download";

/**
 * TASK-26 (D108): raw materials that arrive. On hand = received − used on batches, worked out by the
 * API from the "Raw materials" entries on each batch. Owner and Staff; no costs or prices.
 */
type Unit = "KG" | "G" | "L" | "ML" | "PCS";
const UNITS: Record<Unit, string> = { KG: "kg", G: "g", L: "L", ML: "ml", PCS: "pcs" };

interface Material {
  id: string;
  name: string;
  unit: Unit;
  received: number;
  used: number;
  onHand: number;
  notCounted: number;
  lastReceivedOn: string | null;
}
interface Receipt {
  id: string;
  receivedOn: string;
  material: string;
  quantity: number;
  unit: Unit;
  supplier: string | null;
  note: string | null;
  recordedBy: string;
}

const NEW = "new";
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const qty = (n: number, unit: Unit) => `${n.toLocaleString("en-IN", { maximumFractionDigits: 3 })} ${UNITS[unit]}`;
const showDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const errorText = (err: unknown) => {
  const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(m) ? m.join(", ") : m || "Something went wrong. Please try again.";
};

const field = "mt-1.5 block min-h-[44px] w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-grey-600";
const primary = "min-h-[44px] rounded-lg bg-sand-500 px-4 text-sm font-semibold text-ink hover:bg-sand-700 hover:text-white disabled:opacity-50";
const plain = "min-h-[44px] rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-paper disabled:opacity-50";

function UnitSelect({ id, value, onChange }: { id: string; value: Unit; onChange: (u: Unit) => void }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value as Unit)} className={field}>
      {(Object.keys(UNITS) as Unit[]).map((u) => <option key={u} value={u}>{UNITS[u]}</option>)}
    </select>
  );
}

const emptyReceipt = () => ({ materialId: "", name: "", quantity: "", unit: "KG" as Unit, receivedOn: today(), supplier: "", note: "" });

export default function RawMaterialsPage() {
  const [materials, setMaterials] = useState<Material[] | null>(null);
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState({ materialId: "", from: "", to: "" });
  const [form, setForm] = useState<"receive" | "add" | null>(null);
  const [receipt, setReceipt] = useState(emptyReceipt);
  const [material, setMaterial] = useState({ name: "", unit: "KG" as Unit });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const formRef = useRef<HTMLElement>(null);

  const loadMaterials = useCallback(async () => {
    setMaterials((await api.get("/raw-materials")).data?.data ?? []);
  }, []);
  const loadReceipts = useCallback(async () => {
    const params = Object.fromEntries(Object.entries(filter).filter(([, v]) => v));
    setReceipts((await api.get("/raw-materials/receipts", { params })).data?.data ?? []);
  }, [filter]);

  useEffect(() => {
    async function run() {
      try {
        await loadMaterials();
      } catch (e) {
        setError(errorText(e));
      }
    }
    run();
  }, [loadMaterials]);
  useEffect(() => {
    async function run() {
      try {
        await loadReceipts();
      } catch (e) {
        setError(errorText(e));
      }
    }
    run();
  }, [loadReceipts]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (materials ?? []).filter((m) => m.name.toLowerCase().includes(q));
  }, [materials, search]);
  const chosen = materials?.find((m) => m.id === receipt.materialId);
  // Only units that can be converted are offered for a material already on the list.
  const kinds: Unit[][] = [["KG", "G"], ["L", "ML"], ["PCS"]];
  const allowed = chosen ? kinds.find((k) => k.includes(chosen.unit))! : (Object.keys(UNITS) as Unit[]);

  function openReceive(m?: Material) {
    setReceipt({ ...emptyReceipt(), ...(m ? { materialId: m.id, unit: m.unit } : materials?.length ? {} : { materialId: NEW }) });
    setForm("receive");
    setError("");
    setNotice("");
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  }

  async function save(work: () => Promise<string>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const text = await work();
      setForm(null);
      setNotice(text);
      await Promise.all([loadMaterials(), loadReceipts()]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function submitReceipt(event: FormEvent) {
    event.preventDefault();
    void save(async () => {
      const r = await api.post("/raw-materials/receipts", {
        ...(receipt.materialId === NEW ? { materialName: receipt.name.trim() } : { materialId: receipt.materialId }),
        quantity: Number(receipt.quantity),
        unit: receipt.unit,
        receivedOn: receipt.receivedOn,
        ...(receipt.supplier.trim() ? { supplier: receipt.supplier.trim() } : {}),
        ...(receipt.note.trim() ? { note: receipt.note.trim() } : {}),
      });
      const m: Material = r.data.data.material;
      return `Recorded ${qty(Number(receipt.quantity), receipt.unit)} of ${m.name}. On hand: ${qty(m.onHand, m.unit)}.`;
    });
  }

  function submitMaterial(event: FormEvent) {
    event.preventDefault();
    void save(async () => {
      await api.post("/raw-materials", { name: material.name.trim(), unit: material.unit });
      const text = `${material.name.trim()} is on the list. Use Receive when it arrives.`;
      setMaterial({ name: "", unit: "KG" });
      return text;
    });
  }

  async function download() {
    setError("");
    try {
      await downloadExport("/raw-materials/receipts/export", "raw-material-receipts", "xlsx", filter);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-grey-600">Make › Raw Materials</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Raw Materials</h1>
          <p className="mt-2 max-w-2xl text-sm text-grey-700">
            Record what arrives. On hand goes down when a batch records the materials it used.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} disabled={!materials} onClick={() => openReceive()}>Receive</button>
          <button type="button" className={plain} onClick={() => { setForm("add"); setError(""); setNotice(""); }}>Add material</button>
          <Link href="/imports?kind=raw-materials" className={`${plain} inline-flex items-center`}>Import from Excel</Link>
        </div>
      </div>

      {error && <p role="alert" className="bh-error">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-leaf-200 bg-leaf-100 px-4 py-3 text-sm text-leaf-700">{notice}</p>}

      {form === "receive" && (
        <section ref={formRef} data-testid="receive-form" className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Receive raw material</h2>
          <form onSubmit={submitReceipt} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium" htmlFor="rm-material">
              Material
              <select id="rm-material" required value={receipt.materialId} className={field}
                onChange={(e) => {
                  const m = materials?.find((x) => x.id === e.target.value);
                  setReceipt({ ...receipt, materialId: e.target.value, unit: m?.unit ?? receipt.unit });
                }}>
                <option value="">Select material</option>
                <option value={NEW}>+ New material</option>
                {(materials ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            {receipt.materialId === NEW && (
              <label className="text-sm font-medium" htmlFor="rm-name">
                Name of the new material
                <input id="rm-name" required maxLength={120} value={receipt.name} className={field}
                  onChange={(e) => setReceipt({ ...receipt, name: e.target.value })} />
              </label>
            )}
            <label className="text-sm font-medium" htmlFor="rm-quantity">
              Quantity
              <input id="rm-quantity" required type="number" step="0.01" value={receipt.quantity} className={field}
                onChange={(e) => setReceipt({ ...receipt, quantity: e.target.value })} />
            </label>
            <label className="text-sm font-medium" htmlFor="rm-unit">
              Unit
              <select id="rm-unit" value={receipt.unit} className={field}
                onChange={(e) => setReceipt({ ...receipt, unit: e.target.value as Unit })}>
                {allowed.map((u) => <option key={u} value={u}>{UNITS[u]}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium" htmlFor="rm-date">
              Date received
              <input id="rm-date" required type="date" max={today()} value={receipt.receivedOn} className={field}
                onChange={(e) => setReceipt({ ...receipt, receivedOn: e.target.value })} />
            </label>
            <label className="text-sm font-medium" htmlFor="rm-supplier">
              Supplier (optional)
              <input id="rm-supplier" maxLength={150} value={receipt.supplier} className={field}
                onChange={(e) => setReceipt({ ...receipt, supplier: e.target.value })} />
            </label>
            <label className="text-sm font-medium" htmlFor="rm-note">
              {Number(receipt.quantity) < 0 ? "Note: what this corrects" : "Note (optional)"}
              <input id="rm-note" maxLength={500} required={Number(receipt.quantity) < 0} value={receipt.note} className={field}
                onChange={(e) => setReceipt({ ...receipt, note: e.target.value })} />
            </label>
            <p className="text-xs text-grey-600 sm:col-span-2 lg:col-span-3">
              Typed too much before? Entries are not edited: record the difference with a minus sign (for example -5) and a note.
            </p>
            <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
              <button type="submit" disabled={busy} className={primary}>{busy ? "Saving…" : "Save arrival"}</button>
              <button type="button" className={plain} onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      {form === "add" && (
        <section data-testid="add-form" className="rounded-xl border border-line bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-ink">Add material</h2>
          <form onSubmit={submitMaterial} className="mt-4 grid items-end gap-4 sm:grid-cols-[1fr_140px_auto]">
            <label className="text-sm font-medium" htmlFor="new-name">
              Name
              <input id="new-name" required maxLength={120} value={material.name} className={field}
                onChange={(e) => setMaterial({ ...material, name: e.target.value })} />
            </label>
            <label className="text-sm font-medium" htmlFor="new-unit">
              Unit
              <UnitSelect id="new-unit" value={material.unit} onChange={(unit) => setMaterial({ ...material, unit })} />
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={primary}>{busy ? "Saving…" : "Save material"}</button>
              <button type="button" className={plain} onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      <section className="rounded-xl border border-line bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-ink">Materials</h2>
          <input aria-label="Search materials" type="search" placeholder="Search materials" value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-line px-3 text-sm outline-none focus:border-grey-600 sm:w-64" />
        </div>
        <StackTable><table data-testid="materials" className="w-full text-left text-sm">
          <thead className="bg-paper text-grey-700">
            <tr>
              <th className="px-4 py-3">Material</th>
              <th className="px-4 py-3 text-right">On hand</th>
              <th className="px-4 py-3 text-right">Received</th>
              <th className="px-4 py-3 text-right">Used on batches</th>
              <th className="px-4 py-3">Last received</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {!materials && !error && <tr><td colSpan={6} className="px-4 py-5 text-center text-grey-600">Loading…</td></tr>}
            {materials && shown.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-5 text-center text-grey-600">
                {materials.length ? "No material matches the search." : "No raw materials yet. Click Receive to record the first arrival."}
              </td></tr>
            )}
            {shown.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-3 font-medium">
                  {m.name}
                  {m.notCounted > 0 && (
                    <span className="block text-xs font-normal text-grey-600">
                      {m.notCounted} batch {m.notCounted === 1 ? "entry is" : "entries are"} in a unit that cannot be counted in {UNITS[m.unit]}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-semibold">
                  {qty(m.onHand, m.unit)}
                  {m.onHand < 0 && <span className="block text-xs font-medium text-sand-700">More used than received</span>}
                </td>
                <td className="px-4 py-3 text-right">{qty(m.received, m.unit)}</td>
                <td className="px-4 py-3 text-right">{qty(m.used, m.unit)}</td>
                <td className="px-4 py-3">{m.lastReceivedOn ? showDate(m.lastReceivedOn) : "—"}</td>
                <td className="px-4 py-3">
                  <button type="button" aria-label={`Receive ${m.name}`} onClick={() => openReceive(m)}
                    className="min-h-[44px] rounded-lg border border-line px-3 text-sm font-medium text-ink hover:bg-paper">
                    Receive
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></StackTable>
      </section>

      <section className="rounded-xl border border-line bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 lg:flex-row lg:items-end lg:justify-between">
          <h2 className="font-semibold text-ink">Receipts</h2>
          <div className="grid gap-2 sm:grid-cols-4 sm:items-end">
            <label className="text-xs font-medium text-grey-700">
              Material
              <select value={filter.materialId} onChange={(e) => setFilter({ ...filter, materialId: e.target.value })} className={field}>
                <option value="">All materials</option>
                {(materials ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-grey-700">
              From
              <input type="date" value={filter.from} onChange={(e) => setFilter({ ...filter, from: e.target.value })} className={field} />
            </label>
            <label className="text-xs font-medium text-grey-700">
              To
              <input type="date" value={filter.to} onChange={(e) => setFilter({ ...filter, to: e.target.value })} className={field} />
            </label>
            <button type="button" className={plain} disabled={!receipts?.length} onClick={() => void download()}>Download Excel</button>
          </div>
        </div>
        <StackTable><table data-testid="receipts" className="w-full text-left text-sm">
          <thead className="bg-paper text-grey-700">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Material</th>
              <th className="px-4 py-3 text-right">Quantity</th>
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3">Note</th>
              <th className="px-4 py-3">Recorded by</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {receipts?.length === 0 && <tr><td colSpan={6} className="px-4 py-5 text-center text-grey-600">No arrivals recorded{filter.materialId || filter.from || filter.to ? " for this filter" : " yet"}.</td></tr>}
            {(receipts ?? []).map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-4 py-3">{showDate(r.receivedOn)}</td>
                <td className="px-4 py-3 font-medium">{r.material}</td>
                <td className="px-4 py-3 text-right">{qty(r.quantity, r.unit)}</td>
                <td className="px-4 py-3">{r.supplier ?? "—"}</td>
                <td className="px-4 py-3 text-grey-700">{r.note ?? "—"}</td>
                <td className="px-4 py-3 text-grey-700">{r.recordedBy}</td>
              </tr>
            ))}
          </tbody>
        </table></StackTable>
      </section>
    </div>
  );
}
