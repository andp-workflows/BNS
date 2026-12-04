"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { StackTable } from "@bhini/ui";

interface Ref {
  id: string;
  materialName: string;
  quantity: string | null;
  unit: string | null;
  note: string | null;
  createdAt: string;
  createdBy: { fullName: string; role: string };
}

const input = "rounded-lg border border-line bg-white px-2 py-1.5 text-sm";

/** TASK-10 R1 (BRD 10.17): raw materials used for a stock lot or a bulk batch. Reference only — never stock. */
export default function RawMaterials({ batchId, bulkBatchId }: { batchId?: string; bulkBatchId?: string }) {
  const [refs, setRefs] = useState<Ref[]>([]);
  const [names, setNames] = useState<string[]>([]);
  const [form, setForm] = useState({ materialName: "", quantity: "", unit: "", note: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const listId = `rm-names-${batchId ?? bulkBatchId}`;

  const load = useCallback(async () => {
    const [r, n] = await Promise.all([
      api.get("/raw-material-references", { params: batchId ? { batchId } : { bulkBatchId } }),
      api.get("/raw-material-references/materials"),
    ]);
    setRefs(r.data?.data ?? []);
    setNames(n.data?.data ?? []);
  }, [batchId, bulkBatchId]);

  useEffect(() => {
    async function run() {
      try {
        await load();
      } catch {
        setError("Unable to load raw materials.");
      }
    }
    run();
  }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    try {
      await api.post("/raw-material-references", {
        ...(batchId ? { batchId } : { bulkBatchId }),
        materialName: form.materialName.trim(),
        ...(form.quantity ? { quantity: Number(form.quantity) } : {}),
        ...(form.unit.trim() ? { unit: form.unit.trim() } : {}),
        ...(form.note.trim() ? { note: form.note.trim() } : {}),
      });
      setNotice(`Recorded ${form.materialName.trim()}.`);
      setForm({ materialName: "", quantity: "", unit: "", note: "" });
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
        What went into this batch. A record only — it does not change any stock. To correct an entry, add a new one with a note.
      </p>
      {error && <p role="alert" className="bh-error mt-2">{error}</p>}
      {notice && <p className="mt-2 rounded border border-leaf-200 bg-leaf-100 px-3 py-2 text-sm text-leaf-700">{notice}</p>}
      <form onSubmit={save} className="mt-3 flex flex-wrap items-end gap-2">
        <input aria-label="Material" required list={listId} placeholder="Material" value={form.materialName}
          onChange={(e) => setForm({ ...form, materialName: e.target.value })} className={`${input} w-48`} />
        <datalist id={listId}>
          {names.map((n) => <option key={n} value={n} />)}
        </datalist>
        <input aria-label="Material quantity" type="number" min="0" step="0.01" placeholder="Qty" value={form.quantity}
          onChange={(e) => setForm({ ...form, quantity: e.target.value })} className={`${input} w-24`} />
        <input aria-label="Material unit" placeholder="Unit (kg, L…)" value={form.unit}
          onChange={(e) => setForm({ ...form, unit: e.target.value })} className={`${input} w-28`} />
        <input aria-label="Material note" placeholder="Note (optional)" value={form.note}
          onChange={(e) => setForm({ ...form, note: e.target.value })} className={`${input} w-56`} />
        <button type="submit" className="rounded-lg bg-sand-500 px-3 py-1.5 text-xs font-semibold text-ink">Add</button>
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
              <td className="py-1.5 text-grey-700">{r.createdBy.fullName} · {new Date(r.createdAt).toLocaleString("en-IN")}</td>
            </tr>
          ))}
        </tbody>
      </table></StackTable>
    </section>
  );
}
