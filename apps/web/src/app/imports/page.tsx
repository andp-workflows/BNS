"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChangeEvent, Suspense, useEffect, useState } from "react";

import api from "@/lib/api";
import { saveBlob } from "@/lib/download";
import { StackTable, dmy } from "@bhini/ui";

/**
 * TASK-21 WP-D: Excel imports, three steps each: 1 Download template → 2 Fill it in → 3 Upload.
 * The upload is checked first (dry run: new / updated / unchanged / problems, every problem by
 * row and column, downloadable as .xlsx); nothing is saved until "Import". Running the same file
 * again adds nothing new. Opening stock and products are Owner only, as on their own screens.
 */
type Kind = "products" | "opening-stock" | "customers" | "pre-orders" | "raw-materials";
interface Line {
  row: number;
  status: "NEW" | "UPDATE" | "SAME" | "ERROR";
  label: string;
  messages: string[];
}
interface Result {
  dryRun: boolean;
  fileName: string;
  fatal: string | null;
  notes?: string[];
  summary: { rows: number; new: number; updated: number; unchanged: number; errors: number; imported: number };
  lines: Line[];
  errors: { row: number; column: string; message: string }[];
}
interface MarketDay {
  id: string;
  marketDate: string;
  venue: string;
  status: string;
}

const KINDS: { kind: Kind; title: string; ownerOnly: boolean; what: string; fill: string[] }[] = [
  {
    kind: "products",
    title: "Products",
    ownerOnly: true,
    what: "Add new products and update existing ones (matched by SKU), with the Product Master rules.",
    fill: [
      "One row per product size. SKU, name, size and selling price are required.",
      "Approval, Active and On website have drop-down lists. On website = Yes only for active, APPROVED products.",
      "Leave a cell empty to keep what OPS already has.",
    ],
  },
  {
    kind: "opening-stock",
    title: "Opening stock",
    ownerOnly: true,
    what: "One batch per row from the physical count. Each becomes a batch with an opening stock entry.",
    fill: [
      "Pick the SKU from the list, type the batch code from the label, the expiry date and the units counted.",
      "Dates can be typed as 2027-03-31 or 31/03/2027.",
      "A batch already in OPS is skipped, so uploading the same file twice adds nothing.",
    ],
  },
  {
    kind: "customers",
    title: "Customers",
    ownerOnly: false,
    what: "Add customers, or update the ones OPS already knows (matched by phone).",
    fill: ["One row per person. Name is required; phone is strongly recommended.", "Leave a cell empty to keep what OPS already has."],
  },
  {
    kind: "pre-orders",
    title: "Pre-orders",
    ownerOnly: false,
    what: "Pre-orders for one market day that is still being planned. Rows with the same customer become one pre-order.",
    fill: [
      "One row per product a customer ordered: name, phone, SKU (pick from the list) and quantity.",
      "A customer who already has a pre-order on that day is skipped.",
    ],
  },
  {
    kind: "raw-materials",
    title: "Raw materials",
    ownerOnly: false,
    what: "Raw materials that arrived, one row per arrival. New material names are added to the list.",
    fill: [
      "Material, quantity, unit and the date received are required. Supplier and note are optional.",
      "Units: kg, g, L, ml or pcs (pick from the list).",
      "An arrival that is already recorded is skipped, so uploading the same file twice adds nothing.",
    ],
  },
];

function errorText(err: unknown) {
  const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(m) ? m.join(", ") : m || "Something went wrong. Please try again.";
}
const badge: Record<Line["status"], string> = {
  NEW: "bg-leaf-100 text-leaf-700",
  UPDATE: "bg-sand-100 text-ink",
  SAME: "bg-paper text-grey-700",
  ERROR: "bg-sand-200 text-ink",
};
const word: Record<Line["status"], string> = { NEW: "New", UPDATE: "Update", SAME: "No change", ERROR: "Problem" };

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="rounded-xl border border-line bg-white p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
        <span aria-hidden className="grid h-7 w-7 place-items-center rounded-full bg-leaf-700 text-xs text-white">{n}</span>
        {title}
      </p>
      <div className="mt-3 space-y-2 text-sm text-grey-700">{children}</div>
    </li>
  );
}

function Wizard() {
  const query = useSearchParams();
  const [role, setRole] = useState<string | null>(null);
  const [chosen, setKind] = useState<Kind>(
    KINDS.some((k) => k.kind === query.get("kind")) ? (query.get("kind") as Kind) : "customers",
  );
  const [file, setFile] = useState<File | null>(null);
  const [days, setDays] = useState<MarketDay[]>([]);
  const [dayId, setDayId] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState<"template" | "check" | "import" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/users/me")
      .then((r) => setRole(r.data?.data?.role ?? ""))
      .catch(() => setRole(""));
    api
      .get("/farmer-market/market-days")
      .then((r) => {
        const list: MarketDay[] = (r.data?.data ?? []).filter((d: MarketDay) => d.status === "DRAFT");
        setDays(list);
        setDayId((v) => v || list[0]?.id || "");
      })
      .catch(() => setDays([]));
  }, []);

  const isOwner = role === "ADMIN";
  const kinds = KINDS.filter((k) => isOwner || !k.ownerOnly);
  // Staff opening an Owner-only import land on Customers.
  const kind: Kind = kinds.some((k) => k.kind === chosen) ? chosen : "customers";
  const current = KINDS.find((k) => k.kind === kind)!;

  function choose(k: Kind) {
    setKind(k);
    setFile(null);
    setResult(null);
    setError("");
  }

  async function template() {
    setBusy("template");
    setError("");
    try {
      const r = await api.get(`/imports/${kind}/template`, { responseType: "blob" });
      saveBlob(r.data as Blob, `${kind}-template.xlsx`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  function pick(e: ChangeEvent<HTMLInputElement>) {
    setResult(null);
    setError("");
    setFile(e.target.files?.[0] ?? null);
  }

  async function send(confirm: boolean) {
    if (!file) return;
    setBusy(confirm ? "import" : "check");
    setError("");
    try {
      const form = new FormData();
      form.append("confirm", String(confirm));
      if (kind === "pre-orders" && dayId) form.append("marketDayId", dayId);
      form.append("file", file);
      const r = await api.post(`/imports/${kind}`, form, { headers: { "Content-Type": "multipart/form-data" } });
      setResult(r.data?.data ?? null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function problems() {
    if (!result) return;
    const rows = [
      ...result.errors,
      ...result.lines
        .filter((l) => l.status === "ERROR")
        .flatMap((l) => l.messages.filter((m) => !result.errors.some((e) => e.row === l.row && m === `${e.column}: ${e.message}`)).map((m) => ({ row: l.row, column: "", message: m }))),
    ].sort((a, b) => a.row - b.row);
    const r = await api.post("/imports/errors", { errors: rows }, { responseType: "blob" });
    saveBlob(r.data as Blob, `${kind}-problems.xlsx`);
  }

  if (role === null) return <p className="text-sm text-grey-600">Loading…</p>;
  const s = result?.summary;
  const toImport = s ? s.new + s.updated : 0;
  const problemRows = result?.lines.filter((l) => l.status === "ERROR") ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <p className="text-sm font-medium text-grey-600">Make › Excel imports</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Excel imports</h1>
        <p className="mt-2 text-sm text-grey-700">
          Fill in a template in Excel and upload it. You see what will change before anything is saved.
        </p>
      </div>

      <div role="tablist" aria-label="What to import" className="flex flex-wrap gap-2">
        {kinds.map((k) => (
          <button
            key={k.kind}
            role="tab"
            type="button"
            aria-selected={kind === k.kind}
            onClick={() => choose(k.kind)}
            className={`min-h-[44px] rounded-full border px-4 text-sm font-medium ${kind === k.kind ? "border-ink bg-leaf-700 text-white" : "border-line bg-white text-ink"}`}
          >
            {k.title}
          </button>
        ))}
      </div>
      <p className="text-sm text-grey-700">{current.what}</p>
      {error && <p role="alert" className="bh-error">{error}</p>}

      <ol className="grid gap-3 md:grid-cols-3" data-testid="import-steps">
        <Step n={1} title="Download template">
          <p>An Excel file with the right columns, drop-down lists and a “How to fill” sheet.</p>
          <button
            type="button"
            onClick={() => void template()}
            disabled={busy !== null}
            className="min-h-[44px] rounded-lg bg-sand-500 px-4 text-sm font-semibold text-ink hover:bg-sand-700 hover:text-white disabled:opacity-50"
          >
            {busy === "template" ? "Preparing…" : `Download ${current.title.toLowerCase()} template (.xlsx)`}
          </button>
        </Step>
        <Step n={2} title="Fill it in">
          <ul className="list-disc space-y-1 pl-5">
            {current.fill.map((f) => <li key={f}>{f}</li>)}
            <li>Row 2 (grey) is an example and is never imported.</li>
          </ul>
        </Step>
        <Step n={3} title="Upload">
          {kind === "pre-orders" && (
            <label className="block">
              <span className="text-xs font-medium text-grey-700">Market day (in planning)</span>
              <select value={dayId} onChange={(e) => { setDayId(e.target.value); setResult(null); }} className="mt-1 block min-h-[44px] w-full rounded-lg border border-line bg-white px-2 text-sm">
                {days.length === 0 && <option value="">No market day in planning</option>}
                {days.map((d) => (
                  <option key={d.id} value={d.id}>{dmy(d.marketDate)} · {d.venue}</option>
                ))}
              </select>
            </label>
          )}
          <input aria-label={`${current.title} file`} type="file" accept=".xlsx,.csv" onChange={pick} className="block w-full min-w-0 text-sm" />
          <button
            type="button"
            disabled={!file || busy !== null || (kind === "pre-orders" && !dayId)}
            onClick={() => void send(false)}
            className="min-h-[44px] rounded-lg border border-line bg-white px-4 text-sm font-semibold text-ink disabled:opacity-50"
          >
            {busy === "check" ? "Checking…" : "Check file"}
          </button>
          <p className="text-xs text-grey-600">.xlsx or .csv, up to 5 MB and 5,000 rows.</p>
        </Step>
      </ol>

      {result && (
        <section data-testid="import-result" aria-live="polite" className="space-y-4 rounded-xl border border-line bg-white p-4">
          <p className="text-sm text-ink">
            <b>{result.fileName}</b> {result.dryRun ? "· checked, nothing saved yet" : "· imported"}
          </p>
          {result.fatal ? (
            <p role="alert" className="bh-error">{result.fatal}</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="import-counts">
                {[
                  ["New", s!.new],
                  ["Updated", s!.updated],
                  ["No change", s!.unchanged],
                  ["Problems", s!.errors],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-line bg-paper p-3">
                    <dt className="text-xs text-grey-600">{k}</dt>
                    <dd className="text-2xl font-bold text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
              {(result.notes ?? []).map((n) => (
                <p key={n} role="status" data-testid="import-note" className="rounded-lg bg-sand-100 p-3 text-sm text-ink">{n}</p>
              ))}
              {result.dryRun ? (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={busy !== null || toImport === 0}
                    onClick={() => void send(true)}
                    className="min-h-[44px] rounded-lg bg-sand-500 px-4 text-sm font-semibold text-ink hover:bg-sand-700 hover:text-white disabled:opacity-50"
                  >
                    {busy === "import" ? "Importing…" : toImport ? `Import ${toImport} row${toImport === 1 ? "" : "s"}` : "Nothing new to import"}
                  </button>
                  {s!.errors > 0 && <span className="text-xs text-grey-700">Rows with problems are skipped. Fix them and upload again any time.</span>}
                </div>
              ) : (
                <p className="text-sm font-semibold text-leaf-700" data-testid="imported-count">
                  Imported {s!.imported} row{s!.imported === 1 ? "" : "s"}.{s!.errors ? ` ${s!.errors} row(s) with problems were skipped.` : ""}
                </p>
              )}
              {problemRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-ink">Problems</h2>
                    <button type="button" onClick={() => void problems()} className="min-h-[44px] rounded-lg border border-line px-3 text-xs font-medium text-ink">
                      Download problems (.xlsx)
                    </button>
                  </div>
                  <StackTable>
                    <table className="w-full text-left text-sm" data-testid="import-problems">
                      <thead className="bg-paper text-xs uppercase text-grey-600">
                        <tr><th className="px-3 py-2">Row</th><th className="px-3 py-2">Line</th><th className="px-3 py-2">Problem</th></tr>
                      </thead>
                      <tbody>
                        {problemRows.map((l) => (
                          <tr key={l.row} className="border-t border-line align-top">
                            <td className="px-3 py-2">{l.row}</td>
                            <td className="px-3 py-2">{l.label}</td>
                            <td className="px-3 py-2">{l.messages.join("; ")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </StackTable>
                </div>
              )}
              <details>
                <summary className="cursor-pointer text-sm font-medium text-ink">All rows ({s!.rows})</summary>
                <StackTable>
                  <table className="mt-2 w-full text-left text-sm">
                    <thead className="bg-paper text-xs uppercase text-grey-600">
                      <tr><th className="px-3 py-2">Row</th><th className="px-3 py-2">Line</th><th className="px-3 py-2">Result</th></tr>
                    </thead>
                    <tbody>
                      {result.lines.map((l) => (
                        <tr key={l.row} className="border-t border-line align-top">
                          <td className="px-3 py-2">{l.row}</td>
                          <td className="px-3 py-2">{l.label}</td>
                          <td className="px-3 py-2">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge[l.status]}`}>{word[l.status]}</span>{" "}
                            <span className="text-xs text-grey-700">{l.messages.join("; ")}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </StackTable>
              </details>
            </>
          )}
        </section>
      )}

      {kind === "opening-stock" && (
        <p className="text-xs text-grey-600">
          The CSV import is still on <Link href="/stock/import" className="underline">Stock › Import opening stock</Link>.
        </p>
      )}
    </div>
  );
}

export default function ImportsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-grey-600">Loading…</p>}>
      <Wizard />
    </Suspense>
  );
}
