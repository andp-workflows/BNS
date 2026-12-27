"use client";

import Image from "next/image";
import Link from "next/link";

import { c, packTone, patOf, toneOf } from "@/lib/c";
import { bestBeforeText, inr } from "@/lib/format";
import { stockState, stockText } from "@/lib/rules";
import type { PricedLine, ShopItem, Variant } from "@/lib/types";
import { Art } from "./art";
import { Heart } from "./icons";
import { toggleWish, useBag, useWishlist } from "./store";

export const lineOf = (item: ShopItem, v: Variant): PricedLine => ({
  id: v.id, slug: item.slug, name: item.name, size: v.size, price: v.price, available: v.available, kind: item.kind, cat: item.cat, index: item.index, photo: item.photos[0]?.src,
});

export const productHref = (item: { slug: string }, v?: { sku: string }, many = false) => `/p/${item.slug}${many && v ? `?size=${encodeURIComponent(v.sku)}` : ""}`;

export function HeartButton({ slug, name, size, icon, style }: { slug: string; name: string; size: number; icon: number; style?: React.CSSProperties }) {
  const on = useWishlist().includes(slug);
  return (
    <button type="button" aria-pressed={on} aria-label={on ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`} onClick={() => toggleWish(slug)} className="bx-hit bx-press"
      style={{ position: "absolute", width: size, height: size, borderRadius: 999, border: 0, background: c.white, display: "grid", placeItems: "center", ...style }}>
      <Heart size={icon} fill={on ? c.sand : "none"} />
    </button>
  );
}

/** − qty + (leaf-700), capped at what OPS says is available. */
export function CardStepper({ line, qty }: { line: PricedLine; qty: number }) {
  const { setQty } = useBag();
  const b: React.CSSProperties = { width: 32, height: 38, border: 0, background: "transparent", color: c.white, fontSize: 18, borderRadius: 12 };
  const full = qty >= line.available;
  return (
    <span className="bx-pop bx-dark" role="group" aria-label={`${line.name} ${line.size} in bag`} style={{ display: "flex", alignItems: "center", height: 38, borderRadius: 12, background: c.leaf7, color: c.white, fontWeight: 800 }}>
      <button type="button" onClick={() => setQty(line, qty - 1)} aria-label={`Remove one ${line.name}`} className="bx-hit" style={b}>−</button>
      <span data-testid="card-qty" style={{ minWidth: 18, textAlign: "center", fontSize: 14 }}>{qty}</span>
      <button type="button" onClick={() => setQty(line, qty + 1)} disabled={full} aria-label={`Add one ${line.name}`} className="bx-hit" style={{ ...b, opacity: full ? 0.45 : 1 }}>+</button>
    </span>
  );
}

const act: React.CSSProperties = { height: 44, borderRadius: 12, padding: "0 10px", display: "flex", alignItems: "center", justifyContent: "center", font: "inherit", fontWeight: 800, fontSize: 14, textDecoration: "none" };

export function ProductCard({ item, variant, look }: { item: ShopItem; variant: Variant; look: "home" | "shop" | "slide" }) {
  const { bag, setQty } = useBag();
  const qty = bag[variant.id] ?? 0;
  const state = stockState(variant.available);
  const line = lineOf(item, variant);
  const [bg, fg] = toneOf(item.index);
  const fresh = bestBeforeText(variant.bestBefore);
  const many = item.variants.length > 1;
  const slide = look === "slide";
  const photo = item.photos[0]?.src;
  return (
    <article className="bx-card" data-testid={`${slide ? "slide" : "card"}-${item.slug}`} style={{ position: "relative", background: c.white, border: `1px solid ${c.line}`, borderRadius: 22, overflow: "hidden", display: "flex", flexDirection: "column" }}>
      {/* The picture repeats the name link below, so it is left out of the tab order and of screen readers. */}
      <Link href={productHref(item, variant, many)} tabIndex={-1} aria-hidden="true" className={`bx-pimg ${patOf(item.index)}`} style={{ position: "relative", display: "grid", placeItems: "center", backgroundColor: bg, textDecoration: "none", borderRadius: "21px 21px 0 0" }}>
        {photo ? <Image src={photo} alt="" fill sizes="(max-width: 600px) 80vw, (max-width: 1024px) 40vw, 300px" className="bx-photo" style={{ borderRadius: "inherit" }} /> : look !== "shop" && item.kind ? <Art kind={item.kind} name={item.name} tone={packTone(item.index)} decorative /> : (
          <span aria-hidden="true" className="bx-display" style={{ fontSize: 54, fontWeight: 800, color: fg, opacity: 0.85 }}>{item.name.charAt(0)}</span>
        )}
        {state === "low" && <span style={{ position: "absolute", top: 10, left: 10, background: c.white, color: c.sand7, fontSize: 11, fontWeight: 700, padding: "5px 9px", borderRadius: 999, border: `1px solid ${c.sand2}` }}>{stockText(variant.available)}</span>}
        {state === "out" && <span style={{ position: "absolute", top: 10, left: 10, background: c.ink, color: c.white, fontSize: 11, fontWeight: 700, padding: "5px 9px", borderRadius: 999 }}>Sold out</span>}
        {look === "shop" && <span style={{ position: "absolute", left: 10, bottom: 10, fontSize: 11, fontWeight: 700, color: c.leaf7, background: c.white, borderRadius: 999, padding: "4px 8px" }}>{item.catLabel}</span>}
      </Link>
      {!slide && <HeartButton slug={item.slug} name={item.name} size={34} icon={17} style={{ top: 8, right: 8 }} />}
      <div style={{ padding: "12px 12px 14px", display: "flex", flexDirection: "column", gap: 5, flex: 1 }}>
        <h3 className="bx-pname" style={{ margin: 0, fontWeight: 700, lineHeight: 1.3 }}>
          {slide ? item.name : <Link href={productHref(item, variant, many)} style={{ color: c.ink, textDecoration: "none" }}>{item.name}</Link>}
        </h3>
        {state === "low" && <span className="bx-sr">{stockText(variant.available)}</span>}
        <span style={{ fontSize: 12, color: c.grey6 }}>{variant.size}{fresh && <> · <span style={{ color: c.leaf7, fontWeight: 600, whiteSpace: "nowrap" }}>{fresh}</span></>}</span>
        {slide && (
          <>
            <b style={{ fontSize: 17, marginTop: "auto", paddingTop: 6 }}>{inr(variant.price)}</b>
            <div className="bx-slide-acts">
              <Link href={productHref(item, variant, many)} aria-label={`View ${item.name}`} className="bx-press" style={{ ...act, flex: "0 1 72px", border: `1.5px solid ${c.line}`, color: c.ink }}>View</Link>
              {qty > 0 ? <CardStepper line={line} qty={qty} /> : (
                <button type="button" disabled={state === "out"} onClick={() => setQty(line, 1)} aria-label={state === "out" ? `Sold out: ${item.name}` : `Add to bag: ${item.name} ${variant.size}`} className="bx-press" style={{ ...act, flex: "1 1 auto", border: 0, background: state === "out" ? c.line : c.sand, color: c.ink, whiteSpace: "nowrap" }}>{state === "out" ? "Sold out" : "Add to bag"}</button>
              )}
            </div>
          </>
        )}
        {!slide && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: "auto", paddingTop: 8, flexWrap: "wrap" }}>
          <b style={{ fontSize: 17 }}>{inr(variant.price)}</b>
          {state === "out" ? (
            <span style={{ height: 38, padding: "0 12px", borderRadius: 12, background: c.paper, color: c.grey6, fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center" }}>Sold out</span>
          ) : qty > 0 ? (
            <CardStepper line={line} qty={qty} />
          ) : (
            <button type="button" onClick={() => setQty(line, 1)} aria-label={`Add ${item.name} ${variant.size} to bag`} className="bx-press bx-hit" style={{ height: 38, minWidth: 76, padding: "0 14px", borderRadius: 12, border: `1.5px solid ${c.leaf7}`, background: c.white, color: c.leaf7, font: "inherit", fontWeight: 800, fontSize: 13, letterSpacing: "0.04em" }}>ADD</button>
          )}
        </div>}
      </div>
    </article>
  );
}

export function RecentlyViewed({ list }: { list: { slug: string; name: string; price: number; index: number; photo?: string }[] }) {
  const recent = useRecentItems(list);
  if (!recent.length) return null;
  return (
    <section className="bx-wrap bx-section" aria-labelledby="recent">
      <h2 id="recent" className="bx-display" style={{ margin: "0 0 14px", fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em" }}>Recently viewed</h2>
      <div className="bx-scroll" tabIndex={0} role="group" aria-label="Recently viewed products" style={{ display: "flex", gap: 12, paddingBottom: 6 }}>
        {recent.map((r) => (
          <Link key={r.slug} href={`/p/${r.slug}`} style={{ flex: "none", width: 200, display: "flex", gap: 10, alignItems: "center", background: c.white, border: `1px solid ${c.line}`, borderRadius: 16, padding: 8, textDecoration: "none", color: c.ink }}>
            <span className={patOf(r.index)} style={{ position: "relative", overflow: "hidden", width: 52, height: 52, borderRadius: 12, backgroundColor: toneOf(r.index)[0], flex: "none" }}>{r.photo && <Image src={r.photo} alt="" fill sizes="52px" className="bx-photo" />}</span>
            <span style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 13 }}><b>{r.name}</b><span style={{ color: c.grey6 }}>{inr(r.price)}</span></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

import { useRecent } from "./store";
function useRecentItems<T extends { slug: string }>(list: T[]) {
  const by = new Map(list.map((p) => [p.slug, p]));
  return useRecent().flatMap((s) => by.get(s) ?? []);
}
