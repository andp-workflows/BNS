"use client";

import ExportButtons from "@/components/export-buttons";
import { useEffect, useState } from "react";

import api from "@/lib/api";
import { StackTable } from "@bhini/ui";

/**
 * TASK-13 WP-B: market preparation by product — pre-ordered, sent, extra
 * (sent − pre-ordered) and short. Computed by the API (D47); read-only here.
 */
interface Row {
  productId: string;
  productName: string;
  variantOrSize: string;
  preOrdered: number;
  sent: number;
  extra: number;
  short: number;
}
interface Totals {
  rows: Row[];
  totals: { preOrdered: number; sent: number; extra: number; short: number };
}

export default function ProductTotals({
  marketDayId,
  refreshKey = 0,
  isOwner = false,
}: {
  marketDayId: string;
  refreshKey?: number;
  isOwner?: boolean;
}) {
  const [data, setData] = useState<Totals | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    api
      .get(`/farmer-market/market-days/${marketDayId}/product-totals`)
      .then((r) => live && setData(r.data?.data ?? null))
      .catch(() => live && setError("Could not load the product totals."));
    return () => {
      live = false;
    };
  }, [marketDayId, refreshKey]);

  return (
    <section data-testid="product-totals" className="mt-6 rounded-xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">Preparation by product</h3>
        {isOwner && (
          // Owner only, like the other market exports (TASK-11 D2).
          <ExportButtons path={`/reports/export/market-day/${marketDayId}/product-totals/csv`} baseName="market-day-product-totals" label="Product totals" />
        )}
      </div>
      <p className="mt-1 text-xs text-grey-600">
        Pre-ordered = pre-orders for this market. Extra = sent beyond the pre-orders. Short = pre-ordered but not sent.
      </p>
      {error && <p className="bh-error mt-2">{error}</p>}
      {!data ? (
        !error && <p className="mt-2 text-sm text-grey-600">Loading…</p>
      ) : data.rows.length === 0 ? (
        <p className="mt-2 text-sm text-grey-600">No pre-orders or stock sent yet.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <StackTable><table className="w-full min-w-[480px] text-left text-sm">
            <thead className="bg-paper text-xs uppercase text-grey-600">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2 text-right">Pre-ordered</th>
                <th className="px-3 py-2 text-right">Sent</th>
                <th className="px-3 py-2 text-right">Extra</th>
                <th className="px-3 py-2 text-right">Short</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.productId} className={`border-t border-line ${r.short > 0 ? "bg-sand-100" : ""}`}>
                  <td className="px-3 py-2">
                    {r.productName} <span className="text-xs text-grey-600">{r.variantOrSize}</span>
                  </td>
                  <td className="px-3 py-2 text-right">{r.preOrdered}</td>
                  <td className="px-3 py-2 text-right">{r.sent}</td>
                  <td className="px-3 py-2 text-right">{r.extra}</td>
                  <td data-testid={`short-${r.productId}`} className={`px-3 py-2 text-right ${r.short > 0 ? "font-semibold text-sand-700" : ""}`}>
                    {r.short}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line font-semibold">
                <td className="px-3 py-2">Total</td>
                <td className="px-3 py-2 text-right">{data.totals.preOrdered}</td>
                <td className="px-3 py-2 text-right">{data.totals.sent}</td>
                <td data-testid="extra-total" className="px-3 py-2 text-right">{data.totals.extra}</td>
                <td className="px-3 py-2 text-right">{data.totals.short}</td>
              </tr>
            </tfoot>
          </table></StackTable>
        </div>
      )}
    </section>
  );
}
