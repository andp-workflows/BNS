"use client";

import { useState } from "react";

import { c } from "@/lib/c";
import { orderNumberKey, phoneDigits } from "@/lib/rules";
import type { OrderView } from "@/lib/types";
import { ErrorBox, Field, post } from "./form";
import { OrderCard } from "./order-view";

export function TrackForm() {
  const [phone, setPhone] = useState("");
  const [number, setNumber] = useState("");
  const [errors, setErrors] = useState<{ phone?: string; number?: string; form?: string }>({});
  const [order, setOrder] = useState<OrderView | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setOrder(null);
    const bad = {
      phone: phoneDigits(phone) ? undefined : "Enter a 10-digit mobile number.",
      number: orderNumberKey(number) ? undefined : "Enter the 8-character order number.",
    };
    setErrors(bad);
    if (bad.phone || bad.number) return;
    setBusy(true);
    const r = await post<{ order?: OrderView }>("/api/track", { phone, number });
    setBusy(false);
    if (r.data.order) setOrder(r.data.order);
    else setErrors({ form: r.data.error ?? "Please try again." });
  }

  return (
    <>
      <form onSubmit={submit} noValidate style={{ background: c.white, border: `1px solid ${c.line}`, borderRadius: 20, padding: 18, display: "flex", flexDirection: "column", gap: 12, margin: 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: 12, alignItems: "start" }}>
          <Field label="Mobile number" prefix="+91" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={12} value={phone} onValue={(v) => setPhone(v.replace(/[^\d ]/g, ""))} error={errors.phone} />
          <Field label="Order number" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={9} placeholder="For example 1A2B3C4D" value={number} onValue={setNumber} error={errors.number} />
        </div>
        {errors.form && <ErrorBox>{errors.form}</ErrorBox>}
        <button type="submit" disabled={busy} className="bx-press" style={{ height: 52, borderRadius: 999, border: 0, background: c.leaf7, color: c.white, font: "inherit", fontWeight: 800, fontSize: 16 }}>{busy ? "Looking…" : "Track my order"}</button>
      </form>
      <div aria-live="polite">{order && <OrderCard order={order} />}</div>
    </>
  );
}
