"use client";

import { useEffect, useState } from "react";
import api from "@/lib/api";
import { StackTable } from "@bhini/ui";

interface MarketDayOption {
  id: string;
  marketDate: string;
  venue: string;
}

interface PendingSale {
  id: string;
  quantity: number | string;
  pendingAmount: number | string;
  createdAt: string;
  product?: { productName: string; variantOrSize?: string | null };
  batch?: { batchNumber: string };
  farmerMarketOrder?: {
    customerName?: string | null;
    marketDay?: { marketDate: string; venue: string };
  } | null;
}

const rupees = (v: number | string) => `₹${Number(v || 0).toFixed(2)}`;
const day = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

/** F8: pending payments (GET /sales/pending-payments) with a market-day filter. */
export default function PendingByMarket() {
  const [days, setDays] = useState<MarketDayOption[]>([]);
  const [marketDayId, setMarketDayId] = useState("");
  const [records, setRecords] = useState<PendingSale[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/farmer-market/market-days")
      .then((r) => setDays(Array.isArray(r.data?.data) ? r.data.data : []))
      .catch(() => setDays([]));
  }, []);

  useEffect(() => {
    api
      .get("/sales/pending-payments", { params: marketDayId ? { marketDayId } : {} })
      .then((r) => {
        setRecords(r.data?.data?.records ?? []);
        setTotal(Number(r.data?.data?.totalPendingAmount ?? 0));
        setError("");
      })
      .catch(() => setError("Unable to load pending payments."));
  }, [marketDayId]);

  return (
    <section data-testid="pending-by-market" className="rounded-2xl border border-line bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-ink">Pending sale payments</h2>
          <p className="mt-1 text-sm text-grey-600">
            {records.length} pending · {rupees(total)} due
          </p>
        </div>
        <label className="max-w-full text-sm text-ink">
          Market day{" "}
          <select aria-label="Market day filter" value={marketDayId} onChange={(e) => setMarketDayId(e.target.value)}
            className="ml-2 max-w-[calc(100%-0.5rem)] rounded-lg border border-line bg-white px-3 py-2 text-sm">
            <option value="">All</option>
            {days.map((d) => (
              <option key={d.id} value={d.id}>{day(d.marketDate)} · {d.venue}</option>
            ))}
          </select>
        </label>
      </div>
      {error && <p className="bh-error mt-3">{error}</p>}
      <div className="mt-4 overflow-x-auto">
        <StackTable><table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-paper text-xs uppercase text-grey-600">
            <tr>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Market</th>
              <th className="px-3 py-2">Customer</th>
              <th className="px-3 py-2">Product</th>
              <th className="px-3 py-2 text-right">Qty</th>
              <th className="px-3 py-2 text-right">Due</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {records.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-4 text-center text-grey-600">No pending payments.</td></tr>
            )}
            {records.map((s) => (
              <tr key={s.id}>
                <td className="px-3 py-2">{day(s.createdAt)}</td>
                <td className="px-3 py-2 text-grey-700">
                  {s.farmerMarketOrder?.marketDay
                    ? `${day(s.farmerMarketOrder.marketDay.marketDate)} · ${s.farmerMarketOrder.marketDay.venue}`
                    : "—"}
                </td>
                <td className="px-3 py-2">{s.farmerMarketOrder?.customerName ?? "—"}</td>
                <td className="px-3 py-2">
                  {s.product?.productName} {s.product?.variantOrSize ?? ""}
                  {s.batch && <span className="ml-1 text-xs text-grey-600">{s.batch.batchNumber}</span>}
                </td>
                <td className="px-3 py-2 text-right">{Number(s.quantity)}</td>
                <td className="px-3 py-2 text-right font-semibold text-sand-700">{rupees(s.pendingAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table></StackTable>
      </div>
    </section>
  );
}
