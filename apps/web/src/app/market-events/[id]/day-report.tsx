"use client";

import { useEffect, useState } from "react";
import { Banner, Button, Card, StackTable, Tabs, dmy } from "@bhini/ui";

import api from "@/lib/api";
import { saveBlob } from "@/lib/download";
import { apiError, dayUrl } from "@/lib/market";
import { rupees } from "@/lib/money";

export interface MoneySplit { cash: number; upi: number; card: number; other: number; upiPending: number; payLater: number; received: number; total: number }
interface Row { productId: string; product: string; opening: number | null; sentOrders: number; sentExtra: number; sent: number; handedOver: number; walkIn: number; gift: number; sample: number; damage: number; returned: number; difference: number }
interface Section { id: string | null; name: string; note?: string | null; rows: Row[]; totals: Omit<Row, "productId" | "product" | "opening">; money: MoneySplit; preOrders: { total: number; handedOver: number; uncollected: number } }
interface Report { marketDate: string; combined: Section; cars: Section[]; pickupPoints: Section[] }

export function MoneyList({ money }: { money: MoneySplit }) {
  const rows: [string, number][] = [["Cash", money.cash], ["UPI received", money.upi], ["Card", money.card], ...(money.other ? [["Bank transfer", money.other] as [string, number]] : []), ["UPI pending", money.upiPending], ["Pay later", money.payLater]];
  return (
    <dl className="mt-2 max-w-md divide-y divide-line" data-testid="money">
      {rows.map(([k, v]) => <div key={k} className="flex justify-between py-2 text-base"><dt>{k}</dt><dd className="tabular-nums">{rupees(v)}</dd></div>)}
      <div className="flex justify-between py-2 text-lg font-bold"><dt>Total sales</dt><dd className="tabular-nums">{rupees(money.total)}</dd></div>
    </dl>
  );
}

/** The tally: per car, per pickup point, and all together. Same numbers as the Excel file. */
export function DayReport({ dayId, isOwner, final = false }: { dayId: string; isOwner: boolean; final?: boolean }) {
  const [report, setReport] = useState<Report | null>(null);
  const [at, setAt] = useState("all");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get(`${dayUrl(dayId)}/report`).then((r) => setReport(r.data.data)).catch((e) => setError(apiError(e, "Could not load the day report. Refresh the page.")));
  }, [dayId]);
  if (!report) return error ? <Banner tone="error">{error}</Banner> : <p className="text-base text-grey-600">Loading the day report…</p>;

  const stops = report.pickupPoints.map((p) => ({ key: `p:${p.id}`, stop: true, s: p }));
  const all = [{ key: "all", stop: false, s: report.combined }, ...(report.cars.length > 1 ? report.cars.map((c) => ({ key: `c:${c.id}`, stop: false, s: c })) : []), ...stops];
  const { s, stop } = all.find((x) => x.key === at) ?? all[0];
  const cols: [string, (r: Row | Section["totals"]) => number][] = stop
    ? [["Handed over", (r) => r.handedOver], ["Walk-in sold", (r) => r.walkIn]]
    : [["For orders", (r) => r.sentOrders], ["Extra", (r) => r.sentExtra], ["Handed over", (r) => r.handedOver], ["Walk-in sold", (r) => r.walkIn], ["Gifts", (r) => r.gift], ["Samples", (r) => r.sample], ["Damaged", (r) => r.damage], ["Came back", (r) => r.returned], ["Difference", (r) => r.difference]];
  const opening = at === "all";

  async function download() {
    setBusy(true);
    setError("");
    try {
      const r = await api.get(`${dayUrl(dayId)}/report/xlsx`, { responseType: "blob" });
      saveBlob(r.data as Blob, `day-report-${dmy(report!.marketDate)}.xlsx`);
    } catch {
      setError("The download failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-testid="day-report">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Day report</h2>
        {isOwner && <Button variant={final ? "primary" : "outline"} loading={busy} onClick={() => void download()}>Download day report (Excel)</Button>}
      </div>
      {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}
      <div className="mt-3"><Tabs label="Show" value={at} onChange={setAt} tabs={all.map((x) => ({ value: x.key, label: x.key === "all" ? "Whole day" : x.s.name }))} /></div>
      <p className="mt-3 text-base">{s.preOrders.handedOver} of {s.preOrders.total} pre-orders handed over{s.preOrders.uncollected ? `, ${s.preOrders.uncollected} not collected` : ""}.{s.note ? ` Note at closing: ${s.note}` : ""}</p>
      {s.rows.length === 0 ? (
        <p className="mt-3 text-base text-grey-600">Nothing was loaded or sold here.</p>
      ) : (
        <div className="mt-3">
          <StackTable label="Day report by product">
            <table className="w-full text-left text-base">
              <thead><tr className="border-b border-line text-grey-600"><th className="px-2 py-2 font-semibold">Product</th>{opening && <th className="px-2 py-2 text-right font-semibold">Opening stock</th>}{cols.map(([h]) => <th key={h} className="px-2 py-2 text-right font-semibold">{h}</th>)}</tr></thead>
              <tbody>{s.rows.map((r) => <tr key={r.productId} className="border-b border-line"><td className="px-2 py-2 font-medium">{r.product}</td>{opening && <td className="px-2 py-2 text-right tabular-nums">{r.opening}</td>}{cols.map(([h, f]) => <td key={h} className="px-2 py-2 text-right tabular-nums">{f(r)}</td>)}</tr>)}</tbody>
              <tfoot><tr className="font-bold"><td className="px-2 py-2">Total</td>{opening && <td className="px-2 py-2" />}{cols.map(([h, f]) => <td key={h} className="px-2 py-2 text-right tabular-nums">{f(s.totals)}</td>)}</tr></tfoot>
            </table>
          </StackTable>
        </div>
      )}
      <h3 className="mt-5 text-lg font-semibold">Money</h3>
      <MoneyList money={s.money} />
    </Card>
  );
}
