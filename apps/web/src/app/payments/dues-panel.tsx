"use client";

import ExportButtons from "@/components/export-buttons";
import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { StackTable, StatusPill } from "@bhini/ui";

/** TASK-08 P6: one dues view — orders + market sales, from the one dues rule. */
interface DueRow {
  type: "ORDER" | "MARKET";
  id: string;
  reference: string;
  customerId: string | null;
  customerName: string | null;
  date: string;
  total: number | null;
  collected: number;
  due: number;
  status: "UNPAID" | "PARTIAL";
  saleId?: string;
  orderId?: string;
  paymentId?: string | null;
}
interface Dues {
  rows: DueRow[];
  customerTotals: { customerId: string | null; customerName: string | null; due: number }[];
  totalDue: number;
}
interface HistoryLine {
  when: string;
  text: string;
}

const rupees = (v: number) => `₹${Number(v || 0).toFixed(2)}`;
const day = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const input = "rounded-lg border border-line bg-white px-2 py-1.5 text-sm";

function errorText(err: unknown) {
  const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(m) ? m.join(", ") : m || "Something went wrong.";
}

export default function DuesPanel() {
  const [filters, setFilters] = useState({ customerId: "", marketDayId: "", source: "", status: "", from: "", to: "" });
  const [dues, setDues] = useState<Dues>({ rows: [], customerTotals: [], totalDue: 0 });
  const [days, setDays] = useState<{ id: string; marketDate: string; venue: string }[]>([]);
  const [collect, setCollect] = useState<DueRow | null>(null);
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("CASH");
  const [history, setHistory] = useState<{ row: DueRow; lines: HistoryLine[] } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const params = useCallback(
    () => Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    [filters],
  );

  const load = useCallback(async () => {
    try {
      const res = await api.get("/payments/dues", { params: params() });
      setDues(res.data?.data ?? { rows: [], customerTotals: [], totalDue: 0 });
    } catch (err) {
      setError(errorText(err));
    }
  }, [params]);

  useEffect(() => {
    async function run() {
      await load();
    }
    run();
  }, [load]);

  useEffect(() => {
    api
      .get("/farmer-market/market-days")
      .then((r) => setDays(Array.isArray(r.data?.data) ? r.data.data : []))
      .catch(() => setDays([]));
  }, []);

  function openCollect(row: DueRow) {
    setError("");
    setNotice("");
    setHistory(null);
    setCollect(row);
    setMode("CASH");
    // Order: the field is the NEW cumulative collected amount. Market sale: the amount received now.
    setAmount(String(row.type === "ORDER" ? row.total ?? 0 : row.due));
  }

  async function saveCollect() {
    if (!collect) return;
    setError("");
    try {
      const value = Number(amount);
      if (collect.type === "MARKET") {
        await api.patch(`/sales/${collect.saleId}/payment`, { amountReceived: value, mode });
      } else if (collect.paymentId) {
        await api.patch(`/payments/${collect.paymentId}`, { amount: value, mode });
      } else {
        await api.post("/payments", { orderId: collect.orderId, amount: value, mode });
      }
      setNotice(`Saved: ${collect.reference}.`);
      setCollect(null);
      await load();
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function openHistory(row: DueRow) {
    setError("");
    setCollect(null);
    try {
      let lines: HistoryLine[] = [];
      if (row.type === "MARKET") {
        const res = await api.get(`/sales/${row.saleId}/payment-history`);
        lines = (res.data?.data?.transactions ?? []).map(
          (t: { paymentDate: string; amount: string; mode: string }) => ({
            when: t.paymentDate,
            text: `Received ${rupees(Number(t.amount))} (${t.mode})`,
          }),
        );
      } else if (row.paymentId) {
        const res = await api.get(`/payments/${row.paymentId}/history`);
        lines = (res.data?.data ?? []).map(
          (h: {
            createdAt: string;
            before: { amount?: number; mode?: string } | null;
            after: { amount?: number; mode?: string } | null;
            actor?: { fullName: string };
          }) => ({
            when: h.createdAt,
            text: `${h.before ? `${rupees(h.before.amount ?? 0)} ${h.before.mode ?? ""}` : "—"} → ${rupees(h.after?.amount ?? 0)} ${h.after?.mode ?? ""} · ${h.actor?.fullName ?? ""}`,
          }),
        );
      }
      setHistory({ row, lines });
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <section data-testid="dues-panel" className="space-y-4 rounded-2xl border border-line bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-ink">Dues</h2>
          <p className="mt-1 text-sm text-grey-600">
            {dues.rows.length} open · <span className="font-semibold text-sand-700">{rupees(dues.totalDue)}</span> due (orders + market sales)
          </p>
        </div>
        <div className="flex max-w-full flex-wrap items-end gap-2">
          <select aria-label="Source" value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value })} className={input}>
            <option value="">Orders + market</option>
            <option value="ORDER">Orders</option>
            <option value="MARKET">Market sales</option>
          </select>
          <select aria-label="Due status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className={input}>
            <option value="">Unpaid + partial</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIAL">Partial</option>
          </select>
          <select aria-label="Market day" value={filters.marketDayId} onChange={(e) => setFilters({ ...filters, marketDayId: e.target.value })} className={`${input} max-w-full`}>
            <option value="">Any market day</option>
            {days.map((d) => (
              <option key={d.id} value={d.id}>{day(d.marketDate)} · {d.venue}</option>
            ))}
          </select>
          <input aria-label="From" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} className={input} />
          <input aria-label="To" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} className={input} />
          {filters.customerId && (
            <button type="button" onClick={() => setFilters({ ...filters, customerId: "" })} className="rounded-lg bg-paper px-2 py-1.5 text-xs">
              Customer filter ✕
            </button>
          )}
          <ExportButtons path="/payments/dues/export/csv" baseName="dues" params={params()} />
        </div>
      </div>

      {error && <p role="alert" className="bh-error">{error}</p>}
      {notice && <p className="rounded-lg border border-leaf-200 bg-leaf-100 px-3 py-2 text-sm text-leaf-700">{notice}</p>}

      {collect && (
        <div role="dialog" aria-label="Collect payment" className="rounded-xl border border-sand-200 bg-sand-100 p-4 text-sm">
          <p className="font-semibold text-sand-700">Collect · {collect.reference} · {collect.customerName ?? "Walk-in"}</p>
          <p className="mt-1 text-sand-700">
            {collect.type === "ORDER"
              ? `Order total ${rupees(collect.total ?? 0)} · collected so far ${rupees(collect.collected)} · due ${rupees(collect.due)}`
              : `Pending ${rupees(collect.due)} · collected so far ${rupees(collect.collected)}`}
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="text-xs text-sand-700">
              {collect.type === "ORDER" ? "Total collected so far (new)" : "Amount received now"}
              <input aria-label="Collect amount" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${input} ml-2 w-32`} />
            </label>
            <select aria-label="Mode" value={mode} onChange={(e) => setMode(e.target.value)} className={input}>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="HDFC">HDFC</option>
            </select>
            <button type="button" onClick={() => void saveCollect()} className="rounded-lg bg-sand-500 px-3 py-1.5 text-xs font-semibold text-ink">Save</button>
            <button type="button" onClick={() => setCollect(null)} className="rounded-lg border border-sand-200 bg-white px-3 py-1.5 text-xs">Cancel</button>
          </div>
        </div>
      )}

      {history && (
        <div role="dialog" aria-label="Payment history" className="rounded-xl border border-line bg-paper p-4 text-sm">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-ink">History · {history.row.reference}</p>
            <button type="button" onClick={() => setHistory(null)} className="text-xs underline">Close</button>
          </div>
          {history.lines.length === 0 ? (
            <p className="mt-2 text-grey-600">Nothing collected yet.</p>
          ) : (
            <ol className="mt-2 space-y-1">
              {history.lines.map((l, i) => (
                <li key={i} className="rounded bg-white px-2 py-1">
                  <span className="text-grey-600">{new Date(l.when).toLocaleString("en-IN")}</span> · {l.text}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold text-ink">Customer totals</h3>
        <ul className="mt-2 flex flex-wrap gap-2" aria-label="Customer totals">
          {dues.customerTotals.map((c) => (
            <li key={`${c.customerId}-${c.customerName}`} className="rounded-lg border border-line px-3 py-1.5 text-sm">
              <button
                type="button"
                disabled={!c.customerId}
                onClick={() => c.customerId && setFilters({ ...filters, customerId: c.customerId })}
                className="text-ink hover:underline disabled:no-underline"
              >
                {c.customerName ?? "Walk-in"}
              </button>{" "}
              <span className="font-semibold text-sand-700">{rupees(c.due)}</span>
            </li>
          ))}
          <li className="rounded-lg bg-paper px-3 py-1.5 text-sm font-semibold">
            Total <span>{rupees(dues.totalDue)}</span>
          </li>
        </ul>
      </div>

      <div className="overflow-x-auto">
        <StackTable><table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-paper text-xs uppercase text-grey-600">
            <tr>
              {["Type", "Reference", "Customer", "Date", "Total", "Collected", "Due", "Status", ""].map((h) => (
                <th key={h} className={`px-3 py-2 ${["Total", "Collected", "Due"].includes(h) ? "text-right" : ""}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {dues.rows.length === 0 && (
              <tr><td colSpan={9} className="px-3 py-4 text-center text-grey-600">No dues.</td></tr>
            )}
            {dues.rows.map((r) => (
              <tr key={`${r.type}-${r.id}`}>
                <td className="px-3 py-2 text-xs font-medium text-grey-700">{r.type === "ORDER" ? "Order" : "Market"}</td>
                <td className="px-3 py-2">{r.reference}</td>
                <td className="px-3 py-2">{r.customerName ?? "Walk-in"}</td>
                <td className="whitespace-nowrap px-3 py-2 text-grey-700">{day(r.date)}</td>
                <td className="px-3 py-2 text-right">{r.total === null ? "—" : rupees(r.total)}</td>
                <td className="px-3 py-2 text-right">{rupees(r.collected)}</td>
                <td className="px-3 py-2 text-right font-semibold text-sand-700">{rupees(r.due)}</td>
                <td className="px-3 py-2">
                  <StatusPill status={r.status} size="sm">{r.status}</StatusPill>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <button type="button" onClick={() => openCollect(r)} className="rounded border border-line px-2 py-1 text-xs">Collect</button>
                  <button type="button" onClick={() => void openHistory(r)} className="ml-1 rounded border border-line px-2 py-1 text-xs">History</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></StackTable>
      </div>
    </section>
  );
}
