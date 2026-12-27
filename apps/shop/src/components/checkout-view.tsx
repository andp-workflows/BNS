"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { c, packTone, patOf, toneOf } from "@/lib/c";
import { inr, items } from "@/lib/format";
import { deliveryFor, stockState, validateCheckout, type CheckoutForm, type FieldErrors } from "@/lib/rules";
import type { PayMethod } from "@/lib/types";
import { Art } from "./art";
import { Logo, TabBar } from "./chrome";
import { ErrorBox, Field, post } from "./form";
import { Back, LockI } from "./icons";
import { useBag } from "./store";

export const payOptions: { id: PayMethod; label: string; hint: string }[] = [
  { id: "UPI", label: "UPI", hint: "GPay · PhonePe · Paytm" },
  { id: "CARD", label: "Card", hint: "Visa · Mastercard · RuPay" },
  { id: "NETBANKING", label: "Netbanking", hint: "All major banks" },
];

export function CheckoutHeader({ back }: { back: string }) {
  return (
    <header style={{ background: "rgba(246,241,231,0.95)", borderBottom: `1px solid ${c.line}`, flex: "none" }}>
      <div className="bx-wrap" style={{ paddingTop: 10, paddingBottom: 10, display: "flex", alignItems: "center", gap: 14 }}>
        <Link href={back} aria-label="Back" style={{ width: 44, height: 44, borderRadius: 999, background: c.white, border: `1px solid ${c.line}`, display: "grid", placeItems: "center", flex: "none" }}><Back /></Link>
        <Logo height={36} />
        <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: c.leaf7, fontWeight: 700 }}><LockI />Secure checkout</span>
      </div>
    </header>
  );
}

/** ✓ Bag · 2 Details · 3 Pay */
export function Steps({ at }: { at: 2 | 3 | 4 }) {
  const dot = (bg: string, fg: string): React.CSSProperties => ({ width: 24, height: 24, borderRadius: 999, background: bg, color: fg, display: "grid", placeItems: "center", fontSize: 12 });
  const one = (n: 1 | 2 | 3, label: string) => {
    const done = n < at;
    const now = n === at;
    return (
      <li aria-current={now ? "step" : undefined} style={{ display: "flex", alignItems: "center", gap: 6, color: done ? c.leaf7 : now ? c.ink : c.grey6 }}>
        <span style={done ? dot(c.leaf, c.ink) : now ? dot(c.leaf7, c.white) : dot(c.line, c.ink)}>{done ? "✓" : n}</span>{label}
      </li>
    );
  };
  const bar = (on: boolean) => <li aria-hidden="true" style={{ flex: 1, height: 2, background: on ? c.leaf : c.line }} />;
  return (
    <ol aria-label="Checkout steps" style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 16, fontSize: 13, fontWeight: 700, maxWidth: 560, listStyle: "none", margin: 0, paddingLeft: 0 }}>
      {one(1, "Bag")}{bar(at > 1)}{one(2, "Details")}{bar(at > 2)}{one(3, "Pay")}
    </ol>
  );
}

const card: React.CSSProperties = { background: c.white, border: `1px solid ${c.line}`, borderRadius: 20, padding: 18, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 };

export function CheckoutView({ provider, gateway }: { provider: string; gateway: string }) {
  const router = useRouter();
  const { lines, count, total, priced, setQty, applyStock, clear, say, refresh } = useBag();
  const [form, setForm] = useState<Omit<CheckoutForm, "method"> & { method: CheckoutForm["method"] | "" }>({ phone: "", name: "", address: "", pincode: "", city: "Pune", method: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [edit, setEdit] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  // One key per attempt, so a double tap places one order.
  const key = useRef("");

  const set = <K extends keyof CheckoutForm>(k: K) => (v: CheckoutForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const focusFirst = () => requestAnimationFrame(() => {
    const el = formRef.current?.querySelector<HTMLElement>("[aria-invalid=true], [data-invalid=true]");
    el?.focus();
    el?.scrollIntoView({ block: "center" });
  });

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setNote("");
    const v = validateCheckout({ ...form });
    if (!v.ok) {
      setErrors(v.errors);
      focusFirst();
      return;
    }
    setBusy(true);
    key.current ||= crypto.randomUUID();
    const r = await post<{ next?: string; errors?: FieldErrors; stock?: { productId: string; available: number }[] }>("/api/checkout", {
      key: key.current,
      bag: lines.map((l) => ({ productId: l.id, quantity: l.qty })),
      form: v.form,
    });
    if (r.status === 200 && r.data.next) {
      setPlaced(true);
      clear();
      router.push(r.data.next);
      return;
    }
    key.current = "";
    setBusy(false);
    if (r.data.errors) {
      setErrors(r.data.errors);
      if (r.data.errors.bag) setNote(r.data.errors.bag);
      focusFirst();
      return;
    }
    if (r.data.stock) {
      applyStock(r.data.stock);
      say("Your bag was updated to what is in stock.");
      void refresh();
    }
    setNote(r.data.error ?? "Something went wrong. Please try again.");
    window.scrollTo({ top: 0 });
  }

  const method = payOptions.find((p) => p.id === form.method);
  const d = deliveryFor(form.pincode);
  const charge = d.ok ? d.charge : 0;
  const payText = busy ? "Placing your order…" : provider === "none" ? `Place order · ${inr(total)}` : `Pay ${inr(total)}${method ? ` with ${method.label}` : ""}`;
  const payButton = (wide: boolean) => (
    <button type="submit" form="checkout" disabled={busy || !priced} className={wide ? "bx-wide bx-press" : "bx-press"} data-testid={wide ? "pay" : "pay-bar"} style={{ width: "100%", height: 56, borderRadius: 999, border: 0, background: c.leaf7, color: c.white, font: "inherit", fontWeight: 800, fontSize: 17, opacity: busy ? 0.8 : 1 }}>{payText}</button>
  );

  if (!count)
    return (
      <div className="bx-page bx-paper">
        <CheckoutHeader back="/shop" />
        <main id="main" className="bx-wrap" style={{ width: "100%", padding: "64px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 16, textAlign: "center" }}>
          <h1 className="bx-display" style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.03em" }}>{placed ? "Placing your order…" : "Your bag is empty"}</h1>
          {note && <ErrorBox>{note}</ErrorBox>}
          {!placed && <Link href="/shop" style={{ height: 52, padding: "0 24px", borderRadius: 999, background: c.sand, color: c.ink, fontWeight: 700, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Shop now</Link>}
        </main>
        <TabBar active="bag" />
      </div>
    );

  return (
    <div className="bx-page bx-paper">
      <a href="#main" className="bx-skip">Skip to content</a>
      <CheckoutHeader back="/shop" />
      <main id="main" className="bx-wrap" style={{ width: "100%" }}>
        <Steps at={2} />
        <div className="bx-co">
          <form id="checkout" ref={formRef} onSubmit={pay} noValidate style={{ display: "flex", flexDirection: "column", gap: 14, margin: 0, minWidth: 0 }}>
            <h1 className="bx-sr bx-narrow-only">Checkout</h1>
            <h1 className="bx-display bx-wide" style={{ margin: "6px 0 0", fontSize: 40, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1 }}>Checkout</h1>
            <span style={{ fontSize: 13, color: c.grey6 }}>No account needed. We use your mobile number to find your orders.</span>
            {note && <ErrorBox>{note}</ErrorBox>}

            <section style={card} aria-labelledby="h-contact">
              <h2 id="h-contact" style={{ margin: 0, fontSize: 16, fontWeight: 700, fontFamily: "inherit" }}>Contact</h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: 12, alignItems: "start" }}>
                <Field label="Mobile number" prefix="+91" type="tel" inputMode="numeric" autoComplete="tel-national" name="phone" maxLength={12} placeholder="10-digit number" value={form.phone} onValue={(v) => set("phone")(v.replace(/[^\d ]/g, ""))} error={errors.phone} />
                <Field label="Full name" autoComplete="name" name="name" maxLength={100} value={form.name} onValue={set("name")} error={errors.name} />
              </div>
            </section>

            <section style={card} aria-labelledby="h-address">
              <h2 id="h-address" style={{ margin: 0, fontSize: 16, fontWeight: 700, fontFamily: "inherit" }}>Delivery address</h2>
              <Field label="Address" area autoComplete="street-address" name="address" maxLength={200} value={form.address} onValue={set("address")} error={errors.address} />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(130px, 100%), 1fr))", gap: 12, alignItems: "start" }}>
                <Field label="Pincode" inputMode="numeric" autoComplete="postal-code" name="pincode" maxLength={6} value={form.pincode} onValue={(v) => set("pincode")(v.replace(/\D/g, ""))} error={errors.pincode} />
                <Field label="City" autoComplete="address-level2" name="city" maxLength={50} value={form.city} onValue={set("city")} error={errors.city} />
              </div>
            </section>

            <section style={{ ...card, gap: 10 }} aria-labelledby="h-pay">
              <h2 id="h-pay" style={{ margin: 0, fontSize: 16, fontWeight: 700, fontFamily: "inherit" }}>Pay with</h2>
              <div role="radiogroup" aria-labelledby="h-pay" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {payOptions.map((p, i) => {
                  const on = p.id === form.method;
                  return (
                    <label key={p.id} className="bx-field" style={{ display: "flex", alignItems: "center", gap: 12, border: on ? `2px solid ${c.leaf7}` : `1px solid ${c.line}`, background: on ? c.leaf1 : c.white, borderRadius: 16, padding: "0 16px", minHeight: 56, fontSize: 15, fontWeight: 700, color: c.ink, cursor: "pointer" }}>
                      <input type="radio" name="method" value={p.id} checked={on} data-invalid={i === 0 && errors.method ? true : undefined} onChange={() => set("method")(p.id)} className="bx-sr" />
                      <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: 999, border: `2px solid ${c.leaf7}`, display: "grid", placeItems: "center", flex: "none" }}><span style={{ width: 10, height: 10, borderRadius: 999, background: on ? c.leaf7 : "transparent" }} /></span>
                      {p.label}
                      <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 600, color: on ? c.grey7 : c.grey6, textAlign: "right" }}>{p.hint}</span>
                    </label>
                  );
                })}
              </div>
              {errors.method && <ErrorBox>{errors.method}</ErrorBox>}
              <span style={{ fontSize: 12, color: c.grey6 }}>{provider === "none" ? "We'll confirm payment with you before packing." : `Paid securely through ${gateway}.`} Orders are packed and dispatched after payment.</span>
            </section>
          </form>

          <aside className="bx-co-aside bx-grain" aria-label="Order summary" data-testid="summary" style={{ backgroundColor: c.sand1, border: `1px solid ${c.sand2}`, borderRadius: 20, padding: 18, display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 16, fontWeight: 800 }}>
              <span>Your bag · {items(count)}</span>
              <button type="button" onClick={() => setEdit(!edit)} aria-expanded={edit} className="bx-hit" style={{ border: 0, background: "transparent", font: "inherit", fontWeight: 700, fontSize: 13, color: c.leaf7, textDecoration: "underline", minHeight: 32 }}>{edit ? "Done" : "Edit"}</button>
            </div>
            {lines.map((l) => (
              <div key={l.id} data-testid={`line-${l.slug}`} style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <span className={patOf(l.index)} style={{ position: "relative", overflow: "hidden", width: 56, height: 56, borderRadius: 14, backgroundColor: toneOf(l.index)[0], display: "grid", placeItems: "center", flex: "none" }}>
                  {l.photo ? <Image src={l.photo} alt="" fill sizes="56px" className="bx-photo" /> : l.kind ? <Art kind={l.kind} name={l.name} tone={packTone(l.index)} scale={l.kind === "bottle" || l.kind === "stick" ? 0.34 : 0.4} decorative /> : <span aria-hidden="true" className="bx-display" style={{ fontWeight: 800, fontSize: 22, color: toneOf(l.index)[1] }}>{l.name.charAt(0)}</span>}
                </span>
                <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, fontSize: 14, minWidth: 0 }}>
                  <b>{l.name} · {l.size}</b>
                  <span style={{ color: c.grey7, fontSize: 13 }}>Qty {l.qty}{stockState(l.available) === "low" && <> · <span style={{ color: c.sand7, fontWeight: 700 }}>only {l.available} left</span></>}</span>
                  {edit && (
                    <span role="group" aria-label={`Quantity of ${l.name}`} style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 4 }}>
                      <button type="button" aria-label={`Remove one ${l.name}`} onClick={() => setQty(l, l.qty - 1)} style={{ width: 44, height: 44, borderRadius: 999, border: `1px solid ${c.line}`, background: c.white, fontSize: 20 }}>−</button>
                      <b style={{ minWidth: 26, textAlign: "center" }}>{l.qty}</b>
                      <button type="button" aria-label={`Add one ${l.name}`} disabled={l.qty >= l.available} onClick={() => setQty(l, l.qty + 1)} style={{ width: 44, height: 44, borderRadius: 999, border: `1px solid ${c.line}`, background: c.white, fontSize: 20, opacity: l.qty >= l.available ? 0.45 : 1 }}>+</button>
                    </span>
                  )}
                </div>
                <b style={{ fontSize: 15 }}>{inr(l.price * l.qty)}</b>
              </div>
            ))}
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 14, borderTop: `1px solid ${c.sand2}`, paddingTop: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span>Items</span><span>{inr(total)}</span></div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><span>Delivery</span><span style={{ textAlign: "right" }}>{!d.ok ? "Enter pincode" : charge ? `${inr(charge)}, paid on delivery` : d.label}</span></div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 19, fontWeight: 800, paddingTop: 8, borderTop: `1px dashed ${c.sand}` }}><span>Total</span><span data-testid="total">{inr(total)}</span></div>
            </div>
            {payButton(true)}
          </aside>
        </div>
      </main>
      <div className="bx-narrow-only bx-sticky-bar" style={{ background: c.white, borderTop: `1px solid ${c.line}`, padding: "12px 16px 16px", boxShadow: "0 -12px 30px -18px rgba(31,29,26,.35)" }}>{payButton(false)}</div>
      <TabBar active="bag" tabletOnly />
    </div>
  );
}
