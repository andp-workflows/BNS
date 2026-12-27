"use client";

import { word } from "@/lib/words";
import Link from "next/link";
import { ChangeEvent, useEffect, useState } from "react";

import api from "@/lib/api";
import { StackTable, dmy } from "@bhini/ui";

/**
 * TASK-13 WP-D (BRD 10.3, §13): Owner imports opening stock from the template.
 * Upload → dry run with a row-by-row preview → confirm imports the OK and
 * warning rows. A batch that already exists is refused, so the same file
 * imported twice adds nothing. The real count comes from Amrita (D50).
 */
interface Row {
  line: number;
  sku: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number | null;
  status: "OK" | "WARNING" | "ERROR";
  messages: string[];
}
interface Result {
  dryRun: boolean;
  fileName: string;
  headerError: string | null;
  rows: Row[];
  summary: { total: number; ok: number; warnings: number; errors: number; imported: number };
}

function errorText(err: unknown) {
  const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(m) ? m.join(", ") : m || "Something went wrong. Please try again.";
}
const badge = (s: Row["status"]) =>
  s === "OK" ? "bg-leaf-100 text-leaf-700" : s === "WARNING" ? "bg-sand-100 text-sand-700" : "bg-sand-100 text-ink";

export default function OpeningStockImportPage() {
  const [role, setRole] = useState<string | null>(null);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/users/me")
      .then((r) => setRole(r.data?.data?.role ?? ""))
      .catch(() => setRole(""));
  }, []);

  async function downloadTemplate() {
    try {
      const res = await api.get("/inventory/opening-stock/template", { responseType: "blob" });
      const url = URL.createObjectURL(res.data as Blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "opening-stock-template.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    setResult(null);
    setError("");
    if (!f) return setFile(null);
    setFile({ name: f.name, text: await f.text() });
  }

  async function send(confirm: boolean) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const r = await api.post("/inventory/opening-stock/import", { fileName: file.name, csv: file.text, confirm });
      setResult(r.data?.data ?? null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (role === null) return <p className="text-sm text-grey-600">Loading…</p>;
  if (role !== "ADMIN") return <p className="text-sm text-grey-700">Owner only.</p>;

  const importable = result ? result.summary.ok + result.summary.warnings : 0;
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <p className="text-sm font-medium text-grey-600">
          <Link href="/stock" className="underline">Stock</Link> › Owner
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Import opening stock</h1>
        <p className="mt-2 text-sm text-grey-700">
          Use the template (sku, batch_number, expiry_date as YYYY-MM-DD, quantity, note). Each row becomes a batch with an
          opening stock entry. Check the preview, then confirm.
        </p>
        <p className="mt-2 text-sm">
          <Link href="/imports?kind=opening-stock" className="font-semibold text-leaf-700 underline">Prefer Excel? Use Excel imports →</Link>
        </p>
      </div>
      {error && <p role="alert" className="bh-error">{error}</p>}

      <section className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-4">
        <button type="button" onClick={() => void downloadTemplate()} className="rounded-lg border border-line px-3 py-2 text-sm">
          Download template
        </button>
        <input aria-label="Opening stock file" type="file" accept=".csv,text/csv" onChange={(e) => void pick(e)} className="min-w-0 max-w-full text-sm" />
        <button
          type="button"
          disabled={!file || busy}
          onClick={() => void send(false)}
          className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50"
        >
          {busy && !result ? "Checking…" : "Check file"}
        </button>
      </section>

      {result && (
        <section data-testid="import-preview" className="rounded-xl border border-line bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
            <p className="text-sm text-ink">
              <b>{result.fileName}</b> · {result.summary.total} rows · {result.summary.ok} OK · {result.summary.warnings} warnings ·{" "}
              {result.summary.errors} errors
              {!result.dryRun && <> · <b data-testid="imported-count">{result.summary.imported} imported</b></>}
            </p>
            {result.dryRun && (
              <button
                type="button"
                disabled={busy || importable === 0}
                onClick={() => void send(true)}
                className="rounded-lg bg-sand-500 px-4 py-2 text-sm font-semibold text-ink disabled:opacity-50"
              >
                Confirm import of {importable} row(s)
              </button>
            )}
          </div>
          {result.headerError ? (
            <p className="bh-error m-4">{result.headerError}</p>
          ) : (
            <div className="overflow-x-auto">
              <StackTable><table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-paper text-xs uppercase text-grey-600">
                  <tr>
                    <th className="px-3 py-2">Line</th>
                    <th className="px-3 py-2">SKU</th>
                    <th className="px-3 py-2">Batch</th>
                    <th className="px-3 py-2">Expiry</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((r) => (
                    <tr key={r.line} className="border-t border-line">
                      <td className="px-3 py-2">{r.line}</td>
                      <td className="px-3 py-2">{r.sku}</td>
                      <td className="px-3 py-2">{r.batchNumber}</td>
                      <td className="whitespace-nowrap px-3 py-2">{dmy(r.expiryDate)}</td>
                      <td className="px-3 py-2 text-right">{r.quantity ?? "—"}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge(r.status)}`}>{word(r.status)}</span>{" "}
                        <span className="text-xs text-grey-700">{r.messages.join("; ")}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></StackTable>
            </div>
          )}
          {!result.dryRun && (
            <p className="border-t border-line p-4 text-sm text-leaf-700">
              Imported {result.summary.imported} batch(es). Rows marked ERROR were not imported.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
