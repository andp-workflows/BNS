"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import { categories, chipOrder, routines } from "../../content/shop.config";
import { c } from "@/lib/c";
import { applyFilters, filterQuery, noFilters, packSizes, priceBands, sorts, type Filters, type Sort } from "@/lib/catalogue";
import type { ShopItem } from "@/lib/types";
import { FilterI, SortI } from "./icons";
import { ProductCard } from "./product-card";
import { useWishlist } from "./store";

const chipLabel = (slug: string) => categories.find((k) => k.slug === slug)?.chip ?? slug;
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

const groupTitle: React.CSSProperties = { fontSize: 13, textTransform: "uppercase", letterSpacing: "0.06em", color: c.grey6, fontWeight: 700, padding: 0, marginBottom: 8 };
const row: React.CSSProperties = { display: "flex", alignItems: "center", gap: 10, fontSize: 14, cursor: "pointer", minHeight: 36 };
const check: React.CSSProperties = { width: 18, height: 18, accentColor: c.leaf7, flex: "none" };
const group: React.CSSProperties = { border: 0, margin: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 };

function FilterPanel({ list, f, set, clear, idPrefix }: { list: ShopItem[]; f: Filters; set: (p: Partial<Filters>) => void; clear: () => void; idPrefix: string }) {
  const packs = useMemo(() => packSizes(list), [list]);
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <b style={{ fontSize: 16 }}>Filters</b>
        <button type="button" onClick={clear} className="bx-hit" style={{ border: 0, background: "transparent", color: c.sand7, font: "inherit", fontWeight: 700, fontSize: 13, minHeight: 36 }}>Clear all</button>
      </div>
      <fieldset style={{ ...group, padding: "0 0 14px", borderBottom: `1px solid ${c.sand1}` }}>
        <legend style={groupTitle}>Category</legend>
        {chipOrder.map((s) => (
          <label key={s} style={row}>
            <input type="checkbox" name={`${idPrefix}-cat`} checked={f.cat === s} onChange={() => set({ cat: f.cat === s ? "" : s })} style={check} />
            {chipLabel(s)}
            <span style={{ marginLeft: "auto", color: c.grey6, fontSize: 12 }}>{list.filter((p) => p.cat === s).length}</span>
          </label>
        ))}
      </fieldset>
      <fieldset style={{ ...group, padding: "14px 0", borderBottom: `1px solid ${c.sand1}` }}>
        <legend style={{ ...groupTitle, float: "left" }}>Availability</legend>
        <label style={row}><input type="checkbox" checked={f.stock} onChange={() => set({ stock: !f.stock })} style={check} />In stock only</label>
      </fieldset>
      <fieldset style={{ ...group, padding: "14px 0", borderBottom: `1px solid ${c.sand1}` }}>
        <legend style={{ ...groupTitle, float: "left" }}>Price</legend>
        {priceBands.map((b) => (
          <label key={b.id} style={row}><input type="checkbox" checked={f.price.includes(b.id)} onChange={() => set({ price: toggle(f.price, b.id) })} style={check} />{b.label}</label>
        ))}
      </fieldset>
      <fieldset style={{ ...group, padding: "14px 0 0" }}>
        <legend style={{ ...groupTitle, float: "left" }}>Pack</legend>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {packs.map((p) => {
            const on = f.pack.includes(p);
            return <button key={p} type="button" aria-pressed={on} onClick={() => set({ pack: toggle(f.pack, p) })} className="bx-hit" style={{ padding: "7px 11px", borderRadius: 999, border: on ? `1px solid ${c.leaf7}` : `1px solid ${c.line}`, background: on ? c.leaf7 : c.white, color: on ? c.white : c.ink, font: "inherit", fontSize: 13, fontWeight: 600 }}>{p}</button>;
          })}
        </div>
      </fieldset>
    </>
  );
}

export function ShopView({ list, initial }: { list: ShopItem[]; initial: Filters }) {
  // The URL is the source: a new search or a header link brings new filters in.
  const initialKey = filterQuery(initial);
  const [seen, setSeen] = useState(initialKey);
  const [f, setF] = useState(initial);
  if (seen !== initialKey) {
    setSeen(initialKey);
    setF(initial);
  }
  const wish = useWishlist();
  const filterSheet = useRef<HTMLDialogElement>(null);
  const sortSheet = useRef<HTMLDialogElement>(null);

  const apply = (next: Filters) => {
    setF(next);
    // Keeps the address shareable without asking the server again.
    window.history.replaceState(null, "", `/shop${filterQuery(next)}`);
  };
  const set = (p: Partial<Filters>) => apply({ ...f, ...p });
  const clear = () => apply({ ...noFilters, sort: f.sort });

  const shown = useMemo(() => applyFilters(list, f, new Set(wish)), [list, f, wish]);
  const routine = routines.find((r) => r.slug === f.routine);
  const title = f.cat ? chipLabel(f.cat) : f.wish ? "Wishlist" : routine ? routine.label : "All products";

  const applied: { label: string; remove: () => void }[] = [
    ...(f.cat ? [{ label: chipLabel(f.cat), remove: () => set({ cat: "" }) }] : []),
    ...(routine ? [{ label: routine.label, remove: () => set({ routine: "" }) }] : []),
    ...(f.q ? [{ label: `“${f.q}”`, remove: () => set({ q: "" }) }] : []),
    ...(f.wish ? [{ label: "Wishlist", remove: () => set({ wish: false }) }] : []),
    ...(f.stock ? [{ label: "In stock", remove: () => set({ stock: false }) }] : []),
    ...f.price.map((id) => ({ label: priceBands.find((b) => b.id === id)!.label, remove: () => set({ price: f.price.filter((x) => x !== id) }) })),
    ...f.pack.map((p) => ({ label: p, remove: () => set({ pack: f.pack.filter((x) => x !== p) }) })),
  ];
  const sort = sorts.find((s) => s.id === f.sort)!;
  const chip = (on: boolean): React.CSSProperties => ({ flex: "none", height: 40, padding: "0 16px", borderRadius: 999, border: on ? `1px solid ${c.leaf7}` : `1px solid ${c.line}`, background: on ? c.leaf7 : c.white, color: on ? c.white : c.ink, font: "inherit", fontWeight: 700, fontSize: 14 });
  const tool: React.CSSProperties = { flex: 1, height: 44, borderRadius: 12, border: `1px solid ${c.line}`, background: c.white, color: c.ink, font: "inherit", fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 };
  const closeBar = (ref: React.RefObject<HTMLDialogElement | null>, label: string) => (
    <div style={{ position: "sticky", bottom: 0, background: c.white, borderTop: `1px solid ${c.line}`, padding: "12px 18px calc(12px + env(safe-area-inset-bottom))" }}>
      <button type="button" onClick={() => ref.current?.close()} style={{ width: "100%", height: 52, borderRadius: 999, border: 0, background: c.sand, color: c.ink, font: "inherit", fontWeight: 800, fontSize: 16 }}>{label}</button>
    </div>
  );
  const backdrop = (e: React.MouseEvent<HTMLDialogElement>) => e.target === e.currentTarget && e.currentTarget.close();

  return (
    <div className="bx-wrap" style={{ paddingTop: 14, paddingBottom: 48 }}>
      <nav className="bx-wide" aria-label="Breadcrumb" style={{ display: "flex", gap: 8, fontSize: 13, color: c.grey6, marginBottom: 8 }}>
        <Link href="/" className="bx-hit" style={{ color: c.grey6, textDecoration: "none" }}>Home</Link><span aria-hidden="true">/</span><span aria-current="page" style={{ color: c.ink, fontWeight: 600 }}>{title}</span>
      </nav>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <h1 className="bx-display bx-h2" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.03em" }}>{title}</h1>
        <span data-testid="count" aria-live="polite" style={{ fontSize: 14, color: c.grey6 }}>{shown.length} {shown.length === 1 ? "product" : "products"}</span>
      </div>

      <div className="bx-scroll" role="group" aria-label="Category" style={{ display: "flex", gap: 8, padding: "4px 0 6px", marginBottom: 10 }}>
        {["", ...chipOrder].map((s) => (
          <button key={s || "all"} type="button" aria-pressed={f.cat === s} onClick={() => set({ cat: s, routine: "" })} className="bx-hit" style={chip(f.cat === s)}>{s ? chipLabel(s) : "All"}</button>
        ))}
      </div>

      <div className="bx-narrow-only" style={{ gap: 8, marginBottom: 10 }}>
        <button type="button" onClick={() => filterSheet.current?.showModal()} aria-haspopup="dialog" style={tool}><FilterI />Filter · {applied.length}</button>
        <button type="button" onClick={() => sortSheet.current?.showModal()} aria-haspopup="dialog" style={tool}><SortI />Sort: {sort.short}</button>
      </div>

      <div className="bx-plp">
        <aside className="bx-filters" aria-label="Filters" style={{ background: c.white, border: `1px solid ${c.line}`, borderRadius: 20, padding: 18, maxHeight: "calc(100dvh - 110px)", overflowY: "auto" }}>
          <FilterPanel list={list} f={f} set={set} clear={clear} idPrefix="side" />
        </aside>

        <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {applied.map((a) => (
              <button key={a.label} type="button" onClick={a.remove} className="bx-hit" style={{ height: 34, padding: "0 12px", borderRadius: 999, border: 0, background: c.leaf2, color: c.ink, font: "inherit", fontWeight: 600, fontSize: 13 }}><span className="bx-sr">Remove filter </span>{a.label} <span aria-hidden="true">✕</span></button>
            ))}
            <label className="bx-wide" style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: c.grey6 }}>Sort by
              <select value={f.sort} onChange={(e) => set({ sort: e.target.value as Sort })} style={{ height: 44, borderRadius: 12, border: `1px solid ${c.line}`, background: c.white, font: "inherit", fontSize: 14, padding: "0 10px", color: c.ink }}>
                {sorts.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
          </div>
          <h2 className="bx-sr">Products</h2>
          <div className="bx-grid" data-testid="grid">
            {shown.map(({ item, variant }) => <ProductCard key={item.slug} item={item} variant={variant} look="shop" />)}
          </div>
          {shown.length === 0 && (
            <p data-testid="empty" style={{ textAlign: "center", color: c.grey6, padding: "40px 0", margin: 0 }}>Nothing matches these filters. <button type="button" onClick={clear} style={{ border: 0, background: "transparent", color: c.leaf7, font: "inherit", fontWeight: 700, textDecoration: "underline", minHeight: 44 }}>Clear filters</button></p>
          )}
        </div>
      </div>

      <dialog ref={filterSheet} className="bx-sheet" aria-label="Filters" onClick={backdrop}>
        <div style={{ padding: 18 }}><FilterPanel list={list} f={f} set={set} clear={clear} idPrefix="sheet" /></div>
        {closeBar(filterSheet, `Show ${shown.length} ${shown.length === 1 ? "product" : "products"}`)}
      </dialog>
      <dialog ref={sortSheet} className="bx-sheet" aria-label="Sort" onClick={backdrop}>
        <fieldset style={{ ...group, padding: 18 }}>
          <legend style={{ fontSize: 16, fontWeight: 700, float: "left", marginBottom: 8, padding: 0 }}>Sort by</legend>
          {sorts.map((s) => (
            <label key={s.id} style={{ ...row, minHeight: 48, fontSize: 16 }}><input type="radio" name="sort" checked={f.sort === s.id} onChange={() => { set({ sort: s.id }); sortSheet.current?.close(); }} style={check} />{s.label}</label>
          ))}
        </fieldset>
        {closeBar(sortSheet, "Done")}
      </dialog>
    </div>
  );
}
