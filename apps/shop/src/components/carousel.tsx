"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { c } from "@/lib/c";
import { defaultVariant } from "@/lib/catalogue";
import type { ShopItem } from "@/lib/types";
import { PauseI, PlayI } from "./icons";
import { ProductCard } from "./product-card";

const REDUCE = "(prefers-reduced-motion: reduce)";
const onReduce = (f: () => void) => {
  const m = window.matchMedia(REDUCE);
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
};
export const useReducedMotion = () => useSyncExternalStore(onReduce, () => window.matchMedia(REDUCE).matches, () => false);

/**
 * Stops moving things while somebody is using them: the mouse is on it, the keyboard is in it, or a finger
 * touched it a moment ago. `release` is for the Play button, which itself has the mouse or the focus.
 */
export function useHold(afterTouchMs = 6000) {
  const [hold, setHold] = useState(false);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const set = (on: boolean) => {
    window.clearTimeout(timer.current);
    setHold(on);
  };
  return {
    hold,
    release: () => set(false),
    on: {
      onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === "mouse") set(true); },
      onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === "mouse") set(false); },
      onFocus: (e: React.FocusEvent) => { if ((e.target as HTMLElement).matches(":focus-visible")) set(true); },
      onBlur: (e: React.FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) set(false); },
      onTouchStart: () => set(true),
      onTouchEnd: () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setHold(false), afterTouchMs); },
    },
  };
}

export const AUTO_MS = 4500;
const round: React.CSSProperties = { width: 44, height: 44, borderRadius: 999, border: `1px solid ${c.line}`, background: c.white, color: c.ink, display: "grid", placeItems: "center", padding: 0, flex: "none", fontSize: 20, lineHeight: 1 };

/** Width of one card with its gap. Takes the row itself: observers can fire once more after the page has gone. */
const cardOf = (e: HTMLElement) => {
  const [a, b] = e.children as unknown as HTMLElement[];
  return Math.max(1, b ? b.offsetLeft - a.offsetLeft : e.clientWidth);
};

/** A row of products that moves on by itself, one card every 4.5 s. The row is a normal scroller, so a swipe just works. */
export function ProductCarousel({ id, title, eyebrow, items, small = false, more, everyMs = AUTO_MS }: { id: string; title: string; eyebrow?: string; items: ShopItem[]; small?: boolean; more?: React.ReactNode; everyMs?: number }) {
  const row = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { hold, release, on } = useHold();
  const goal = useRef({ i: 0, until: 0 }); // where a slide under way will end, so quick taps add up
  const [paused, setPaused] = useState(false);
  const [at, setAt] = useState(0);
  const [fit, setFit] = useState({ pages: 1, step: 1, last: 0 });

  const toCard = (i: number) => {
    goal.current = { i, until: Date.now() + 600 };
    const e = row.current;
    e?.scrollTo({ left: i * cardOf(e), behavior: reduce ? "auto" : "smooth" });
  };
  const move = (by: number) => {
    const e = row.current;
    if (!e) return;
    const now = Date.now() < goal.current.until ? goal.current.i : Math.round(e.scrollLeft / cardOf(e));
    const end = now >= fit.last || e.scrollLeft >= e.scrollWidth - e.clientWidth - 4;
    toCard(by > 0 ? (end ? 0 : now + by) : now <= 0 ? fit.last : now + by);
  };

  useEffect(() => {
    const e = row.current;
    if (!e) return;
    const measure = () => {
      const last = Math.max(0, Math.ceil((e.scrollWidth - e.clientWidth - 4) / cardOf(e))); // the furthest card that can stand first
      const step = Math.max(1, Math.floor((e.clientWidth + 20) / cardOf(e)), Math.ceil(last / 9)); // never more than 10 dots
      setFit({ last, step, pages: Math.ceil(last / step) + 1 });
    };
    const o = new ResizeObserver(measure);
    o.observe(e);
    return () => o.disconnect();
  }, [items.length]);

  const moves = fit.last > 0;
  const running = moves && !reduce && !paused && !hold;
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => { if (!document.hidden) move(1); }, everyMs);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `move` only reads the row
  }, [running, fit.last, everyMs]);

  if (!items.length) return null;
  const page = Math.min(fit.pages - 1, Math.ceil(at / fit.step));
  return (
    <section aria-roledescription="carousel" aria-labelledby={id} data-testid={id} data-running={running} className={small ? "bx-car bx-car-small" : "bx-car"} {...on}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 12, marginBottom: 14 }}>
        <div>
          {eyebrow && <span style={{ fontSize: 12, fontWeight: 700, color: c.leaf7, letterSpacing: "0.08em", textTransform: "uppercase" }}>{eyebrow}</span>}
          <h2 id={id} className={small ? "bx-display" : "bx-display bx-h2"} style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.03em", ...(small ? { fontSize: 26 } : {}) }}>{title}</h2>
        </div>
        {more}
      </div>
      <div ref={row} id={`${id}-row`} className="bx-car-row bx-scroll" data-testid={`${id}-row`} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / cardOf(e.currentTarget)))}>
        {items.map((p, i) => (
          <div key={p.slug} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${items.length}`} className="bx-car-slide">
            <ProductCard item={p} variant={defaultVariant(p)} look="slide" />
          </div>
        ))}
      </div>
      {/* The space is kept while the row is measured, so nothing below it jumps. */}
      <div className="bx-car-bar">
        {moves && (
          <>
            <button type="button" className="bx-press bx-car-arrow" style={round} onClick={() => move(-1)} aria-label={`${title}: previous products`} aria-controls={`${id}-row`}>‹</button>
            <span className="bx-car-dots">
              {Array.from({ length: fit.pages }, (_, i) => (
                <button key={i} type="button" className="bx-car-dot" onClick={() => toCard(Math.min(fit.last, i * fit.step))} aria-label={`${title}: go to product ${Math.min(fit.last, i * fit.step) + 1}`} aria-current={i === page || undefined} />
              ))}
            </span>
            <span className="bx-car-count" aria-hidden="true">{Math.min(items.length, at + 1)} / {items.length}</span>
            <button type="button" className="bx-press bx-car-arrow" style={round} onClick={() => move(1)} aria-label={`${title}: next products`} aria-controls={`${id}-row`}>›</button>
            {!reduce && (
              <button type="button" className="bx-press" style={round} data-testid={`${id}-pause`} aria-label={paused ? `${title}: play` : `${title}: pause`} onClick={() => { setPaused(!paused); if (paused) release(); }}>
                {paused ? <PlayI /> : <PauseI />}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
