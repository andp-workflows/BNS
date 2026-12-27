"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { StackTable, dmyTime } from "@bhini/ui";

interface Ref {
  id: string;
  materialName: string;
  quantity: string | null;
  unit: string | null;
  note: string | null;
  createdAt: string;
  createdBy: { fullName: string; role: string };
}

const UNIT: Record<string, string> = { KG: "kg", G: "g", L: "L", ML: "ml", PCS: "pcs" };
interface Form {
  materialName: string;
  quantity: string;
  /** null: not typed, so the material's own unit. */
  unit: string | null;
  note: string;
}
const EMPTY: Form = { materialName: "", quantity: "", unit: null, note: "" };
const input = "rounded-lg border border-line bg-white px-2 py-1.5 text-sm";

/** TASK-10 R1 (BRD 10.17): raw materials used for a stock lot or a bulk batch. Lowers raw materials on hand (TASK-26), never product stock. */
export default function RawMaterials({ batchId, bulkBatchId }: { batchId?: string; bulkBatchId?: string }) {
  const [refs, setRefs] = useState<Ref[]>([]);
  const [names, setNames] = useState<string[]>([]);
  const [units, setUnits] = useState<Record<string, string>>({});
  const [warning, setWarning] = useState("");
  const [form, setForm] = useState<Form>(EMPTY);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // Until a unit is typed, the material's own unit is used, also when the list loads after the name was typed.
  const unit = form.unit ?? units[form.materialName.trim().toLowerCase()] ?? "";
  const listId = `rm-names-${batchId ?? bulkBatchId}`;

  const load = useCallback(async () => {
    const [r, n, m] = await Promise.all([
      api.get("/raw-material-references", { params: batchId ? { batchId } : { bulkBatchId } }),
      api.get("/raw-material-references/materials"),
      api.get("/raw-materials"),
    ]);
    setRefs(r.data?.data ?? []);
    setNames(n.data?.data ?? []);
    setUnits(Object.fromEntries((m.data?.data ?? []).map((x: { name: string; unit: string }) => [x.name.toLowerCase(), UNIT[x.unit]])));
  }, [batchId, bulkBatchId]);

  useEffect(() => {
    async function run() {
      try {
        await load();
      } catch {
        setError("Could not load raw materials. Refresh the page and try again.");
      }
    }
    run();
  }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setWarning("");
    try {
      const saved = await api.post("/raw-material-references", {
        ...(batchId ? { batchId } : { bulkBatchId }),
        materialName: form.materialName.trim(),
        ...(form.quantity ? { quantity: Number(form.quantity) } : {}),
        ...(unit.trim() ? { unit: unit.trim() } : {}),
        ...(form.note.trim() ? { note: form.note.trim() } : {}),
      });
      setWarning(saved.data?.data?.warning ?? "");
      setNotice(`Recorded ${form.materialName.trim()}.`);
      setForm(EMPTY);
      await load();
    } catch (err) {
      const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
      setError(Array.isArray(m) ? m.join(", ") : m || "Could not save.");
    }
  }

  return (
    <section data-testid="raw-materials" className="rounded-xl border border-line bg-white p-4 shadow-sm">
      <h3 className="font-semibold text-ink">Raw materials</h3>
      <p className="mt-1 text-xs text-grey-600">
        What went into this batch. It lowers the quantity on hand in <Link href="/raw-materials" className="underline">Raw Materials</Link>, never product stock.
        To correct an entry, add a new one with a minus quantity (for example -2) and a note.
      </p>
      {error && <p role="alert" className="bh-error mt-2">{error}</p>}
      {notice && <p className="mt-2 rounded border border-leaf-200 bg-leaf-100 px-3 py-2 text-sm text-leaf-700">{notice}</p>}
      {warning && <p role="status" data-testid="material-warning" className="mt-2 rounded border border-sand-200 bg-sand-100 px-3 py-2 text-sm text-ink">{warning}</p>}
      <form onSubmit={save} className="mt-3 flex flex-wrap items-end gap-2">
        <input aria-label="Material" required list={listId} placeholder="Material" value={form.materialName}
          onChange={(e) => setForm({ ...form, materialName: e.target.value, unit: null })} className={`${input} w-48`} />
        <datalist id={listId}>
          {names.map((n) => <option key={n} value={n} />)}
        </datalist>
        <input aria-label="Material quantity" type="number" step="0.01" placeholder="Qty" value={form.quantity}
          onChange={(e) => setForm({ ...form, quantity: e.target.value })} className={`${input} w-24`} />
        <input aria-label="Material unit" required={Boolean(form.quantity)} list={`${listId}-units`} placeholder="Unit (kg, L…)" value={unit}
          onChange={(e) => setForm({ ...form, unit: e.target.value })} className={`${input} w-28`} />
        <datalist id={`${listId}-units`}>
          {Object.values(UNIT).map((u) => <option key={u} value={u} />)}
        </datalist>
        <input aria-label="Material note" required={Number(form.quantity) < 0} placeholder="Note (optional)" value={form.note}
          onChange={(e) => setForm({ ...form, note: e.target.value })} className={`${input} w-56`} />
        <button type="submit" className="rounded-lg border border-leaf-700 bg-white text-leaf-700 hover:bg-leaf-100 px-3 py-1.5 text-xs font-semibold">Add</button>
      </form>
      <StackTable><table className="mt-3 w-full text-left text-sm">
        <thead className="text-xs uppercase text-grey-600">
          <tr><th className="py-1.5">Material</th><th className="py-1.5">Qty</th><th className="py-1.5">Note</th><th className="py-1.5">Recorded by</th></tr>
        </thead>
        <tbody className="divide-y divide-line">
          {refs.length === 0 && <tr><td colSpan={4} className="py-3 text-grey-600">None recorded.</td></tr>}
          {refs.map((r) => (
            <tr key={r.id}>
              <td className="py-1.5 font-medium">{r.materialName}</td>
              <td className="py-1.5">{r.quantity === null ? "—" : `${Number(r.quantity)} ${r.unit ?? ""}`}</td>
              <td className="py-1.5 text-grey-700">{r.note ?? ""}</td>
              <td className="py-1.5 text-grey-700">{r.createdBy.fullName} · {dmyTime(r.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table></StackTable>
    </section>
  );
}
