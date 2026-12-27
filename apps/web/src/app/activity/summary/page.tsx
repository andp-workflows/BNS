"use client";

import ExportButtons from "@/components/export-buttons";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { StackTable } from "@bhini/ui";

type GroupBy = "employee" | "product" | "batch";
interface Row {
  key: string;
  label: string;
  counts: Record<string, number>;
  total: number;
  unitsPacked: number;
  stockQty: number;
}
interface Summary {
  groupBy: GroupBy;
  activityTypes: string[];
  rows: Row[];
  totals: { counts: Record<string, number>; total: number; unitsPacked: number; stockQty: number };
  incentiveFormula: string;
}

const LABELS: Record<string, string> = {
  BATCH_CREATED: "Batch created",
  BATCH_UPDATED: "Batch updated",
  PRODUCTION_ENTRY: "Production",
  RAW_MATERIAL_REF: "Raw material",
  PACKING: "Packing",
  STOCK_UPDATE: "Stock update",
  MARKET_ENTRY: "Market",
  PAYMENT_UPDATE: "Payment",
  ORDER_PACKED: "Order packed",
};
const input = "rounded-lg border border-line bg-white px-2 py-1.5 text-sm";

/** TASK-10 R3 (BRD 10.18): employee / product / batch activity counts. Owner only. No money, no incentive value. */
export default function EmployeeSummaryPage() {
  const [role, setRole] = useState<string | null>(null);
  const [groupBy, setGroupBy] = useState<GroupBy>("employee");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const params = useCallback(
    () => ({ groupBy, ...(from ? { from } : {}), ...(to ? { to } : {}) }),
    [groupBy, from, to],
  );

  useEffect(() => {
    api.get("/users/me").then((r) => setRole(r.data?.data?.role ?? "")).catch(() => setRole(""));
  }, []);

  useEffect(() => {
    if (role !== "ADMIN") return;
    api
      .get("/reports/incentive-summary", { params: params() })
      .then((r) => {
        setData(r.data?.data ?? null);
        setError("");
      })
      .catch(() => setError("Could not load the summary. Refresh the page and try again."));
  }, [role, params]);

  if (role === null) return <p className="text-sm text-grey-600">Loading…</p>;
  if (role !== "ADMIN") {
    return (
      <section className="rounded-xl border border-sand-200 bg-sand-100 p-6">
        <h1 className="text-xl font-semibold text-ink">Not permitted</h1>
        <p className="mt-2 text-sm text-ink">Only the Owner can see the employee summary.</p>
      </section>
    );
  }

  const types = data?.activityTypes ?? [];
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div>
        <Link href="/activity" className="text-sm text-grey-600 underline">← Activity log</Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Employee summary</h1>
        <p className="mt-1 text-sm text-grey-600">
          Counts of recorded work. No money and no incentive value — incentive formula: {data?.incentiveFormula ?? "not configured"}.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" className="inline-flex rounded-lg border border-line bg-white p-1 text-sm">
          {(["employee", "product", "batch"] as const).map((g) => (
            <button key={g} role="tab" type="button" aria-selected={groupBy === g} onClick={() => setGroupBy(g)}
              className={`rounded-md px-4 py-1.5 font-medium ${groupBy === g ? "bg-leaf-700 text-white" : "text-grey-700"}`}>
              By {g}
            </button>
          ))}
        </div>
        <label className="text-xs text-grey-600">From <input aria-label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={input} /></label>
        <label className="text-xs text-grey-600">To <input aria-label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} className={input} /></label>
        <ExportButtons path="/reports/export/incentive-summary/csv" baseName={`activity-summary-${groupBy}`} params={params()} onDone={setNotice} />
        {notice && <span className="text-xs text-grey-600">{notice}</span>}
      </div>

      {error && <p role="alert" className="bh-error">{error}</p>}

      <section className="overflow-x-auto rounded-xl border border-line bg-white shadow-sm">
        <StackTable><table data-testid="summary-table" className="w-full min-w-[1000px] text-left text-sm">
          <thead className="bg-paper text-xs uppercase text-grey-600">
            <tr>
              <th className="px-3 py-2">{groupBy}</th>
              {types.map((t) => <th key={t} className="px-2 py-2 text-right">{LABELS[t] ?? t}</th>)}
              <th className="px-2 py-2 text-right">Total</th>
              <th className="px-2 py-2 text-right">Units packed</th>
              <th className="px-3 py-2 text-right">Stock qty</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {data?.rows.length === 0 && <tr><td colSpan={types.length + 4} className="px-3 py-4 text-center text-grey-600">No activity in this range.</td></tr>}
            {data?.rows.map((r) => (
              <tr key={r.key}>
                <td className="px-3 py-2 font-medium">{r.label}</td>
                {types.map((t) => <td key={t} className={`px-2 py-2 text-right ${r.counts[t] ? "" : "text-grey-600"}`}>{r.counts[t]}</td>)}
                <td className="px-2 py-2 text-right font-semibold">{r.total}</td>
                <td className="px-2 py-2 text-right">{r.unitsPacked}</td>
                <td className="px-3 py-2 text-right">{r.stockQty}</td>
              </tr>
            ))}
          </tbody>
          {data && (
            <tfoot className="border-t border-line bg-paper font-semibold">
              <tr>
                <td className="px-3 py-2">Total</td>
                {types.map((t) => <td key={t} className="px-2 py-2 text-right">{data.totals.counts[t]}</td>)}
                <td className="px-2 py-2 text-right">{data.totals.total}</td>
                <td className="px-2 py-2 text-right">{data.totals.unitsPacked}</td>
                <td className="px-3 py-2 text-right">{data.totals.stockQty}</td>
              </tr>
            </tfoot>
          )}
        </table></StackTable>
      </section>
    </div>
  );
}
