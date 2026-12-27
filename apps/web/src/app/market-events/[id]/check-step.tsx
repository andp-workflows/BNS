"use client";

import { useState } from "react";
import { Banner, Button, Card } from "@bhini/ui";

import { downloadExport } from "@/lib/download";
import { apiError, dayUrl, openSheet, plural, type PreOrder } from "@/lib/market";

import { FormWarnings } from "./form-warnings";
import type { StepProps } from "./page";
import { OrderList } from "./pre-orders-step";
import { PreOrderSheet } from "./pre-order-sheet";

/** Step 3: what still needs fixing, what to take off the form, and what to share and print. */
export function CheckStep({ board, done, go }: StepProps) {
  const [sheet, setSheet] = useState<PreOrder | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const open = board.preOrders.filter((o) => o.status === "OPEN");
  const noPoint = open.filter((o) => !o.pickupPointId);
  const noPhone = open.filter((o) => o.pickupPointId && !o.customerPhone);
  const planning = board.day.status === "DRAFT";
  const fix = noPoint.length > 0 && board.day.status !== "CLOSED";

  async function get(key: string, work: () => Promise<string>) {
    setBusy(key);
    setError("");
    try {
      setMessage(await work());
    } catch (e) {
      setError(apiError(e, "The download failed. Try again."));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-5">
      {fix && (
        <Card tone="sand" data-testid="needs-point">
          <h2 className="font-display text-xl font-bold">{plural(noPoint.length, "pre-order")} {noPoint.length === 1 ? "needs" : "need"} a pickup point</h2>
          <OrderList orders={noPoint} onOpen={setSheet} action="Choose" />
        </Card>
      )}
      <Card>
        <h2 className="font-display text-xl font-bold">Check with your customers</h2>
        <p className="mt-1 text-base text-grey-600">The list has name, mobile, pickup point, items and amount. Share it on your WhatsApp group, then correct what they tell you.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {open.length > 0 ? (
            <>
              <Button size="lg" loading={busy === "list"} onClick={() => void get("list", async () => { await downloadExport(`${dayUrl(board.day.id)}/pre-orders/export/csv`, "pre-orders-to-check"); return "Downloaded pre-orders-to-check.xlsx."; })}>Download verification list (Excel)</Button>
              <Button size="lg" variant="outline" loading={busy === "pack"} onClick={() => void get("pack", async () => { await openSheet(`/reports/print/car-packing/${board.day.id}`); return "The packing list opened in a new tab, ready to print."; })}>Packing list per car</Button>
              <Button size="lg" variant="outline" onClick={() => go("pre-orders")}>Correct a pre-order</Button>
            </>
          ) : (
            <Button size="lg" onClick={() => go("pre-orders")}>Add pre-orders</Button>
          )}
        </div>
        {message && <p role="status" className="mt-3 text-base">{message}</p>}
        {error && <div className="mt-3"><Banner tone="error">{error}</Banner></div>}
        {noPhone.length > 0 && <p className="mt-3 text-base text-grey-700">Without a mobile number: {noPhone.map((o) => o.customerName).join(", ")}.</p>}
      </Card>
      {planning && <FormWarnings board={board} always />}
      {planning && <Button size="lg" variant="secondary" onClick={() => go("load")}>Next: Load cars</Button>}
      {sheet && <PreOrderSheet board={board} order={sheet} onClose={() => setSheet(null)} onSaved={async (m) => { setSheet(null); await done(m); }} />}
    </div>
  );
}
