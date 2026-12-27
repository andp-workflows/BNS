"use client";

import { useState } from "react";
import { Button, Card, EmptyState, SearchField, StackTable, StatusPill, Tabs } from "@bhini/ui";

import { plural, type PreOrder } from "@/lib/market";
import { rupees } from "@/lib/money";

import { FormImport } from "./form-import";
import { FormWarnings } from "./form-warnings";
import type { StepProps } from "./page";
import { PreOrderSheet } from "./pre-order-sheet";

const VIEWS = [
  { value: "customer", label: "By customer" },
  { value: "product", label: "By product" },
  { value: "point", label: "By pickup point" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** Step 2: pre-orders in, by Google Form or by hand; and what they add up to. */
export function PreOrdersStep(props: StepProps) {
  const { board, done, go } = props;
  const planning = board.day.status === "DRAFT";
  const [view, setView] = useState<View>("customer");
  const [q, setQ] = useState("");
  const [sheet, setSheet] = useState<PreOrder | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const live = board.preOrders.filter((o) => o.status !== "CANCELLED");
  const cancelled = board.preOrders.filter((o) => o.status === "CANCELLED");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = live.filter((o) => words.every((w) => `${o.customerName} ${o.customerPhone ?? ""} ${o.pickupPoint ?? ""}`.toLowerCase().includes(w)));

  const ways = (
    <>
      <Button size="lg" onClick={() => setImporting(true)}>Import from Google Form</Button>
      <Button size="lg" variant="outline" onClick={() => setSheet("new")}>Add pre-order</Button>
    </>
  );

  if (importing) return <FormImport {...props} onClose={() => setImporting(false)} />;

  return (
    <div className="space-y-5">
      {planning ? (
        live.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {ways}
            <Button size="lg" variant="outline" onClick={() => go("check")}>Next: Check & share</Button>
          </div>
        )
      ) : (
        <p className="text-base text-grey-600">{board.day.status === "CLOSED" ? "This market day is closed." : "The market has started, so no new pre-orders. Sell it as a walk-in instead."}</p>
      )}

      {live.length === 0 ? (
        <EmptyState title="No pre-orders yet" description={planning ? "Download the answers of your Google Form and import that file, or add one by hand." : "Nothing was pre-ordered for this market."} action={planning ? <div className="flex flex-wrap justify-center gap-2">{ways}</div> : <Button variant="outline" onClick={() => go(board.day.status === "CLOSED" ? "close" : "sell")}>{board.day.status === "CLOSED" ? "See the day report" : "Go to Sell"}</Button>} />
      ) : (
        <Card>
          <Tabs label="Show pre-orders" tabs={[...VIEWS]} value={view} onChange={setView} />
          <div className="mt-4">
            {view === "customer" && (
              <>
                <SearchField label="Find a pre-order" placeholder="Name, mobile or pickup point" value={q} onChange={setQ} className="mb-3 max-w-md" />
                <OrderList orders={shown} onOpen={setSheet} />
                {shown.length === 0 && <p className="py-3 text-base text-grey-600">Nobody matches “{q}”. Clear the search to see everyone.</p>}
              </>
            )}
            {view === "product" && <ByProduct {...props} />}
            {view === "point" && (
              <div className="space-y-5">
                {[...board.pickupPoints.map((p) => ({ id: p.id as string | null, title: [p.name, p.pickupTime, board.routes.find((r) => r.id === p.routeId)?.name].filter(Boolean).join(" · ") })), { id: null, title: "No pickup point yet" }].map((p) => {
                  const mine = live.filter((o) => (o.pickupPointId ?? null) === p.id);
                  if (!mine.length && p.id === null) return null;
                  return (
                    <section key={p.id ?? "none"}>
                      <h3 className="text-lg font-semibold">{p.title}</h3>
                      <p className="text-base text-grey-600">{plural(mine.length, "pre-order")}, {rupees(mine.reduce((n, o) => n + o.amount, 0))}</p>
                      <OrderList orders={mine} onOpen={setSheet} />
                    </section>
                  );
                })}
              </div>
            )}
          </div>
          {cancelled.length > 0 && view === "customer" && (
            <details className="mt-4">
              <summary className="flex min-h-11 cursor-pointer items-center text-base font-semibold">Cancelled ({cancelled.length})</summary>
              <ul>{cancelled.map((o) => <li key={o.id} className="py-1 text-base text-grey-600">{o.customerName}: {o.items.map((i) => `${i.quantity} × ${i.label}`).join(", ")}{o.cancelReason ? ` (${o.cancelReason})` : ""}</li>)}</ul>
            </details>
          )}
        </Card>
      )}
      {planning && <FormWarnings board={board} />}
      {sheet && <PreOrderSheet board={board} order={sheet === "new" ? null : sheet} onClose={() => setSheet(null)} onSaved={async (m) => { setSheet(null); await done(m); }} />}
    </div>
  );
}

export function OrderList({ orders, onOpen, action = "Change" }: { orders: PreOrder[]; onOpen: (o: PreOrder) => void; action?: string }) {
  return (
    <ul className="divide-y divide-line" data-testid="pre-order-list">
      {orders.map((o) => (
        <li key={o.id} className="flex items-center justify-between gap-3 py-3">
          <span className="min-w-0 flex-1 text-base">
            <b>{o.customerName}</b> <span className="text-grey-600">{o.customerPhone ?? "no mobile"}</span>
            <span className="block">{o.items.map((i) => `${i.quantity} × ${i.label}`).join(", ")}</span>
            <span className="flex flex-wrap items-center gap-2 text-grey-600">
              {o.pickupPoint ?? <StatusPill tone="warning">Needs a pickup point</StatusPill>} · {rupees(o.amount)}
            </span>
          </span>
          {o.status === "COMPLETED" ? <StatusPill tone="success">Handed over</StatusPill> : <Button variant="quiet" aria-label={`${action} ${o.customerName}`} onClick={() => onOpen(o)}>{action}</Button>}
        </li>
      ))}
    </ul>
  );
}

function ByProduct({ board }: StepProps) {
  const rows = board.products.filter((p) => p.preOrdered > 0 || p.listed);
  return (
    <StackTable>
      <table className="w-full text-left text-base" data-testid="by-product">
        <thead><tr className="border-b border-line text-grey-600">
          {["Product", "Ordered", "Available", "Left"].map((h, i) => <th key={h} className={`px-2 py-2 font-semibold ${i ? "text-right" : ""}`}>{h}</th>)}
        </tr></thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.productId} className="border-b border-line last:border-0">
              <td className="px-2 py-2 font-medium">{p.label}</td>
              <td className="px-2 py-2 text-right tabular-nums">{p.preOrdered}</td>
              <td className="px-2 py-2 text-right tabular-nums">{Math.round((p.preOrdered + p.left) * 100) / 100}</td>
              <td className="px-2 py-2 text-right tabular-nums">{p.soldOut ? <StatusPill tone="error">Sold out</StatusPill> : p.left}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </StackTable>
  );
}
