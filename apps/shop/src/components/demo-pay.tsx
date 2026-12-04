"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { c } from "@/lib/c";
import { inr } from "@/lib/format";
import type { PayMethod } from "@/lib/types";
import { CheckoutHeader, payOptions, Steps } from "./checkout-view";
import { ErrorBox, post } from "./form";

/** Clearly a demo: no money moves. Pay records the payment in OPS; Fail leaves the order unpaid. */
export function DemoPay({ id, number, total, method }: { id: string; number: string; total: number; method: PayMethod }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const label = payOptions.find((p) => p.id === method)!.label;

  async function go(result: "pay" | "fail") {
    setBusy(true);
    setError("");
    const r = await post<{ outcome?: string }>(`/api/pay/${id}`, { result });
    if (r.data.outcome === "paid" || r.data.outcome === "cancelled") return router.push(`/order/${id}`);
    setBusy(false);
    setError(r.data.outcome === "failed" ? "The payment didn't go through. Nothing was charged. Your order is saved: try again." : (r.data.error ?? "Please try again."));
  }

  return (
    <div className="bx-page bx-paper">
      <CheckoutHeader back={`/order/${id}`} />
      <main id="main" className="bx-wrap" style={{ width: "100%", maxWidth: 560, paddingBottom: 56 }}>
        <Steps at={3} />
        <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 20 }}>
          <div data-testid="demo-banner" style={{ background: c.ink, color: c.white, borderRadius: 16, padding: "12px 16px", fontWeight: 700, fontSize: 15, textAlign: "center" }}>Demo payment, no money moves</div>
          <div className="bx-grain" style={{ backgroundColor: c.sand1, border: `1px solid ${c.sand2}`, borderRadius: 22, padding: 22, display: "flex", flexDirection: "column", gap: 6, alignItems: "center", textAlign: "center" }}>
            <h1 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: c.sand7, fontFamily: "inherit" }}>Demo · Pay with {label}</h1>
            <span data-testid="demo-total" className="bx-display" style={{ fontSize: 52, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1 }}>{inr(total)}</span>
            <span style={{ fontSize: 14, color: c.grey7 }}>Order {number}</span>
          </div>
          {error && <ErrorBox>{error}</ErrorBox>}
          <button type="button" disabled={busy} onClick={() => void go("pay")} className="bx-press" style={{ height: 60, borderRadius: 999, border: 0, background: c.leaf7, color: c.white, font: "inherit", fontWeight: 800, fontSize: 17, opacity: busy ? 0.8 : 1 }}>{busy ? "One moment…" : `Pay ${inr(total)} (demo)`}</button>
          <button type="button" disabled={busy} onClick={() => void go("fail")} className="bx-press" style={{ height: 52, borderRadius: 999, border: `1.5px solid ${c.line}`, background: c.white, color: c.ink, font: "inherit", fontWeight: 700, fontSize: 15 }}>Fail this payment (demo)</button>
          <Link href={`/order/${id}`} style={{ textAlign: "center", fontWeight: 700, fontSize: 14, minHeight: 44, display: "grid", placeItems: "center" }}>Pay later, see my order</Link>
        </div>
      </main>
    </div>
  );
}
