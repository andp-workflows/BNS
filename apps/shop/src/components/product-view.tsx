"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { delivery } from "../../content/shop.config";
import { c, patOf, toneOf } from "@/lib/c";
import { bestBeforeText, inr, items } from "@/lib/format";
import { deliveryFor, stockState, stockText } from "@/lib/rules";
import type { ShopItem } from "@/lib/types";
import { BigArt } from "./art";
import { ErrorBox } from "./form";
import { CalCheck, ZoomI } from "./icons";
import { HeartButton, lineOf } from "./product-card";
import { rememberViewed, useBag } from "./store";

const label: React.CSSProperties = { fontSize: 14, fontWeight: 700 };

export function ProductView({ item, startSku, related, content }: { item: ShopItem; startSku: string; related: ShopItem[]; content: { about: string; ingredients: string; howTo: string; shipping: string } }) {
  const router = useRouter();
  const { bag, setQty } = useBag();
  const [sku, setSku] = useState(startSku);
  const [qty, setCount] = useState(1);
  const [pin, setPin] = useState("");
  const [pinResult, setPinResult] = useState<ReturnType<typeof deliveryFor> | null>(null);
  const [justAdded, setJustAdded] = useState(false);
  const zoom = useRef<HTMLDialogElement>(null);
  const v = item.variants.find((x) => x.sku === sku) ?? item.variants[0];
  const state = stockState(v.available);
  const inBag = bag[v.id] ?? 0;
  const room = Math.max(0, v.available - inBag);
  const n = Math.min(qty, Math.max(1, room));
  const fresh = bestBeforeText(v.bestBefore);
  const [bg, fg] = toneOf(item.index);

  useEffect(() => rememberViewed(item.slug), [item.slug]);

  const add = () => {
    if (justAdded) return router.push("/checkout");
    if (!room) return;
    setQty(lineOf(item, v), inBag + n);
    setCount(1);
    setJustAdded(true);
  };
  const pick = (s: string) => {
    setSku(s);
    setCount(1);
    setJustAdded(false);
  };
  const step = (d: number) => {
    setJustAdded(false);
    setCount(Math.max(1, Math.min(n + d, Math.max(1, room))));
  };

  const blocked = state === "out" || (!room && !justAdded);
  const addText = state === "out" ? "Sold out" : justAdded ? "Added · View bag →" : !room ? "All in your bag" : `Add to bag · ${inr(v.price * n)}`;
  const stepper = (h: number, w: number, mid: number) => (
    <div role="group" aria-label="Quantity" style={{ display: "flex", alignItems: "center", border: `1px solid ${c.line}`, borderRadius: 999, height: h, background: c.white, flex: "none" }}>
      <button type="button" onClick={() => step(-1)} disabled={n <= 1} aria-label="Decrease quantity" style={{ width: w, height: h - 2, border: 0, borderRadius: 999, background: "transparent", fontSize: 22, color: c.ink, opacity: n <= 1 ? 0.45 : 1 }}>−</button>
      <span data-testid="pdp-qty" aria-live="polite" style={{ width: mid, textAlign: "center", fontWeight: 800 }}>{n}</span>
      <button type="button" onClick={() => step(1)} disabled={n >= room} aria-label="Increase quantity" style={{ width: w, height: h - 2, border: 0, borderRadius: 999, background: "transparent", fontSize: 22, color: c.ink, opacity: n >= room ? 0.45 : 1 }}>+</button>
    </div>
  );
  const addButton = (h: number, extra: React.CSSProperties) => (
    <button type="button" onClick={add} disabled={blocked} className="bx-press" data-testid="add-to-bag" style={{ flex: 1, height: h, borderRadius: 999, border: 0, background: blocked ? c.line : c.sand, color: c.ink, font: "inherit", fontWeight: 800, fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 10px", minWidth: 0, ...extra }}>{addText}</button>
  );

  const thumbs = [["bx-grain", c.sand2], ["bx-leafpat", c.leaf1], ["bx-tri", c.sand1], ["", c.leaf2]] as const;
  const [thumb, setThumb] = useState(0);
  const art = (height: number) => (item.kind ? <BigArt kind={item.kind} name={item.name} tone={c.leaf} height={height} /> : <span role="img" aria-label={`${item.name} (illustration)`} className="bx-display" style={{ position: "relative", fontSize: height * 0.6, fontWeight: 800, color: c.sand7, lineHeight: 1 }}>{item.name.charAt(0)}</span>);
  const accordion = [["About this product", content.about], ["Ingredients", content.ingredients], ["How to use", content.howTo], ["Shipping & returns", content.shipping]];

  return (
    <>
      <div className="bx-wrap">
        <nav className="bx-wide" aria-label="Breadcrumb" style={{ display: "flex", gap: 8, paddingTop: 18, fontSize: 13, color: c.grey6 }}>
          <Link href="/" className="bx-hit" style={{ color: c.grey6, textDecoration: "none" }}>Home</Link><span aria-hidden="true">/</span>
          <Link href={`/shop?cat=${item.cat}`} className="bx-hit" style={{ color: c.grey6, textDecoration: "none" }}>{item.catLabel}</Link><span aria-hidden="true">/</span>
          <span aria-current="page" style={{ color: c.ink, fontWeight: 600 }}>{item.name}</span>
        </nav>

        <div className="bx-pdp">
          <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
            <div className={`bx-gallery ${thumbs[thumb][0]}`} style={{ position: "relative", backgroundColor: thumbs[thumb][1], display: "grid", placeItems: "center", overflow: "hidden" }}>
              <div className="bx-leafpat" style={{ position: "absolute", width: "62%", aspectRatio: "1", borderRadius: 999, backgroundColor: c.paper, maxHeight: "92%" }} />
              {art(266)}
              <HeartButton slug={item.slug} name={item.name} size={44} icon={20} style={{ top: 14, right: 14 }} />
              <button type="button" onClick={() => zoom.current?.showModal()} aria-haspopup="dialog" className="bx-hit" style={{ position: "absolute", left: 14, bottom: 14, display: "flex", alignItems: "center", gap: 6, background: c.white, border: 0, borderRadius: 999, padding: "6px 10px", font: "inherit", fontSize: 12, fontWeight: 600, color: c.ink }}><ZoomI />Tap to zoom</button>
            </div>
            <div className="bx-wide" role="group" aria-label="Views" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 10 }}>
              {thumbs.map(([p, color], i) => (
                <button key={i} type="button" aria-label={`View ${i + 1}`} aria-pressed={thumb === i} onClick={() => setThumb(i)} className={p} style={{ height: 104, borderRadius: 16, backgroundColor: color, border: thumb === i ? `2px solid ${c.leaf7}` : "2px solid transparent" }} />
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 15, minWidth: 0 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: c.sand7, letterSpacing: "0.08em", textTransform: "uppercase" }}>{item.catLabel}</span>
            <h1 className="bx-display bx-pdp-h1" style={{ margin: 0, fontWeight: 800, lineHeight: 1.02, letterSpacing: "-0.03em" }}>{item.name}</h1>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}><span data-testid="pdp-price" style={{ fontSize: 28, fontWeight: 800 }}>{inr(v.price)}</span><span style={{ fontSize: 14, color: c.grey6 }}>{v.size} · incl. of all taxes</span></div>

            <div role="group" aria-labelledby="size-l" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span id="size-l" style={label}>Size</span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, maxWidth: 420 }}>
                {item.variants.map((s) => {
                  const on = s.sku === v.sku;
                  return (
                    <button key={s.sku} type="button" aria-pressed={on} onClick={() => pick(s.sku)} data-testid={`size-${s.sku}`} className="bx-press" style={{ height: 64, borderRadius: 16, border: on ? `2px solid ${c.leaf7}` : `1px solid ${c.line}`, background: on ? c.leaf2 : c.white, font: "inherit", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2 }}>
                      <b style={{ fontSize: 15, color: c.ink }}>{s.size}</b><span style={{ fontSize: 13, color: on ? c.leaf7 : c.grey6 }}>{inr(s.price)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bx-leafpat" data-testid="stock-line" style={{ backgroundColor: state === "low" ? c.sand1 : c.leaf1, border: `1px solid ${state === "low" ? c.sand2 : c.leaf2}`, borderRadius: 18, padding: "14px 16px", display: "flex", gap: 12, alignItems: "center", maxWidth: 520 }}>
              <span style={{ width: 40, height: 40, borderRadius: 12, background: c.white, display: "grid", placeItems: "center", flex: "none" }}><CalCheck size={22} stroke={c.leaf7} w={2} /></span>
              <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 14, alignItems: "flex-start" }}>
                {state === "out" ? <b style={{ background: c.ink, color: c.white, borderRadius: 999, padding: "2px 10px" }}>Sold out</b> : <b style={{ color: state === "low" ? c.sand7 : c.leaf7 }}>{stockText(v.available)}</b>}
                <span>{fresh || "More is being made"}</span>
              </div>
            </div>

            <form onSubmit={(e) => { e.preventDefault(); setPinResult(deliveryFor(pin)); }} style={{ display: "flex", gap: 8, maxWidth: 520, margin: 0 }}>
              <label htmlFor="pin" className="bx-sr">Delivery pincode</label>
              <span className="bx-field" style={{ flex: 1, minWidth: 0, height: 48, border: `1px solid ${c.line}`, borderRadius: 14, background: c.white, display: "flex" }}>
                <input id="pin" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="postal-code" placeholder="Enter pincode to check delivery" style={{ flex: 1, minWidth: 0, border: 0, outline: "none", background: "transparent", padding: "0 14px", font: "inherit", fontSize: 14, color: c.ink }} />
              </span>
              <button type="submit" style={{ height: 48, padding: "0 16px", borderRadius: 14, border: `1.5px solid ${c.leaf7}`, background: c.white, color: c.leaf7, font: "inherit", fontWeight: 800, fontSize: 14 }}>Check</button>
            </form>
            <div aria-live="polite" data-testid="pin-result" style={{ fontSize: 12, color: c.grey6, marginTop: -8, maxWidth: 520 }}>
              {!pinResult ? delivery.label : pinResult.ok ? <span style={{ color: c.leaf7, fontWeight: 700 }}>✓ We deliver to {pin}. {pinResult.charge ? `Delivery ${inr(pinResult.charge)}` : pinResult.label}</span> : <ErrorBox>{pinResult.message}</ErrorBox>}
            </div>

            <div className="bx-wide bx-pdp-actions" style={{ display: "flex", gap: 12, alignItems: "center" }}>
              {stepper(56, 48, 28)}
              {addButton(56, { maxWidth: 360 })}
            </div>
            {inBag > 0 && <span style={{ fontSize: 13, color: c.leaf7, fontWeight: 600 }}>{items(inBag)} of this size in your bag</span>}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {["Handmade", "Small batch", "Made in Pune"].map((t) => <span key={t} style={{ padding: "8px 12px", borderRadius: 999, background: c.white, border: `1px solid ${c.line}`, fontSize: 13, fontWeight: 600 }}>{t}</span>)}
            </div>

            <div style={{ borderTop: `1px solid ${c.line}` }}>
              {accordion.map(([t, body], i) => (
                <details key={t} open={i === 0} style={{ borderBottom: `1px solid ${c.line}`, padding: "2px 0" }}>
                  <summary style={{ fontWeight: 700, fontSize: 15, cursor: "pointer" }}>{t}</summary>
                  <p style={{ margin: "-2px 0 12px", fontSize: 14, lineHeight: 1.6 }}>{body}</p>
                </details>
              ))}
            </div>
          </div>
        </div>

        <section style={{ paddingBottom: 48 }} aria-labelledby="related">
          <h2 id="related" className="bx-display" style={{ margin: "0 0 14px", fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em" }}>Goes well with</h2>
          <div className="bx-related">
            {related.map((r) => {
              const [rbg, rfg] = toneOf(r.index);
              const min = Math.min(...r.variants.map((x) => x.price));
              return (
                <Link key={r.slug} href={`/p/${r.slug}`} data-testid="related" className="bx-card" style={{ textDecoration: "none", color: c.ink, background: c.white, border: `1px solid ${c.line}`, borderRadius: 18, padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                  <span className={patOf(r.index)} style={{ height: 110, borderRadius: 12, backgroundColor: rbg, display: "grid", placeItems: "center" }}><span aria-hidden="true" className="bx-display" style={{ fontSize: 40, fontWeight: 800, color: rfg }}>{r.name.charAt(0)}</span></span>
                  <b style={{ fontSize: 14 }}>{r.name}</b><span style={{ fontSize: 13, color: c.grey6 }}>{r.variants.length > 1 ? "from " : ""}{inr(min)}</span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>

      <dialog ref={zoom} className="bx-zoom bx-grain" aria-label={`${item.name}, larger view`} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center", position: "relative", backgroundColor: bg, color: fg }}>
          {art(460)}
          <button type="button" autoFocus onClick={() => zoom.current?.close()} style={{ position: "absolute", top: 14, right: 14, height: 44, padding: "0 16px", borderRadius: 999, border: 0, background: c.white, color: c.ink, font: "inherit", fontWeight: 700 }}>Close</button>
        </div>
      </dialog>

      <div className="bx-narrow-only bx-sticky-bar" data-testid="pdp-bar" style={{ background: c.white, borderTop: `1px solid ${c.line}`, padding: "12px 16px 16px", gap: 10, alignItems: "center", boxShadow: "0 -12px 30px -18px rgba(31,29,26,.35)" }}>
        {stepper(52, 44, 24)}
        {addButton(52, {})}
      </div>
    </>
  );
}
