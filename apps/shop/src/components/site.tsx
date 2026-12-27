"use client";

import { useSearchParams } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { c } from "@/lib/c";
import { dmy } from "@/lib/format";
import { BAND_ROTATE_MS, BAND_SECONDS, fallbackSite, ratingText, type ReviewPage, type SiteContent, type SiteReview } from "@/lib/site";
import { useHold, useReducedMotion } from "./carousel";
import { PauseI, PlayI } from "./icons";

/**
 * TASK-23: the website content from OPS for every client component (the layout loads it on the server),
 * plus the Reviews panel, which any button on the page can open.
 */
const SiteCtx = createContext<{ site: SiteContent; openReviews: () => void }>({ site: fallbackSite(), openReviews: () => undefined });

export const useSite = () => useContext(SiteCtx).site;
export const useOpenReviews = () => useContext(SiteCtx).openReviews;

export function SiteProvider({ site, children }: { site: SiteContent; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const back = useRef<HTMLElement | null>(null);
  const openReviews = useCallback(() => {
    back.current = document.activeElement as HTMLElement | null;
    setOpen(true);
  }, []);
  /** Runs after the native dialog closed (it gives focus back itself); the tab is focused again as a fallback. */
  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => {
      if (!document.activeElement || document.activeElement === document.body) back.current?.focus?.();
    });
  }, []);
  return (
    <SiteCtx.Provider value={{ site, openReviews }}>
      {children}
      {open && <ReviewsPanel site={site} onClose={close} />}
      <Suspense fallback={null}><OpenFromUrl onOpen={openReviews} /></Suspense>
    </SiteCtx.Provider>
  );
}

/** "View on website ↗" in OPS opens the panel with ?reviews=1. */
function OpenFromUrl({ onOpen }: { onOpen: () => void }) {
  const q = useSearchParams();
  const want = q.get("reviews") === "1";
  useEffect(() => {
    if (want) onOpen();
  }, [want, onOpen]);
  return null;
}

// ---------- stars: sand-500 fill, ink outline, always with words ----------
const STAR = "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z";

export function Stars({ value, size = 16, label = true }: { value: number; size?: number; label?: boolean }) {
  const id = useId();
  const full = Math.floor(value);
  const part = value - full;
  return (
    <span role="img" aria-label={label ? `${ratingText(value)} out of 5 stars` : undefined} aria-hidden={label ? undefined : true} data-stars={value} style={{ display: "inline-flex", gap: 2, verticalAlign: "middle" }}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = i < full ? 1 : i === full ? part : 0;
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id={`${id}-${i}`}>
                <stop offset={fill} stopColor={c.sand} />
                <stop offset={fill} stopColor={c.white} />
              </linearGradient>
            </defs>
            <path d={STAR} fill={`url(#${id}-${i})`} stroke={c.ink} strokeWidth={1.4} strokeLinejoin="round" />
          </svg>
        );
      })}
    </span>
  );
}

/** "★★★★☆ 4.6 out of 5 · 23 reviews" */
export function RatingLine({ average, count, size = 18 }: { average: number | null; count: number; size?: number }) {
  if (average === null || !count) return null;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }} data-testid="rating">
      <Stars value={average} size={size} label={false} />
      <span style={{ fontWeight: 700 }}>{ratingText(average)} out of 5</span>
      <span style={{ color: c.grey7 }}>· {count} review{count === 1 ? "" : "s"}</span>
    </span>
  );
}

export function ReviewCard({ r, showProduct = true }: { r: SiteReview; showProduct?: boolean }) {
  const date = dmy(r.date);
  return (
    <figure data-testid="review" style={{ margin: 0, background: c.white, border: `1px solid ${c.line}`, borderRadius: 18, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
      <Stars value={r.stars} size={16} />
      <blockquote style={{ margin: 0, fontSize: 15, lineHeight: 1.55, overflowWrap: "anywhere" }}>{r.text}</blockquote>
      <figcaption style={{ fontSize: 13, color: c.grey7 }}>
        <b style={{ color: c.ink }}>{r.name}</b> · <span style={{ whiteSpace: "nowrap" }}>{date}</span>
        {showProduct && r.product ? <> · {r.product}</> : null}
      </figcaption>
    </figure>
  );
}

// ---------- the top band ----------
/**
 * The green band under the menu: text and speed from OPS (Settings → Website), from the config when OPS is down. It scrolls without a seam, and stops
 * for the mouse, the keyboard, a finger and the pause button. With reduced motion: one message at a time, every 4 s (D97).
 */
export function PromoStrip() {
  const { band } = useSite();
  const msgs = band.messages.filter((m) => m.trim());
  const reduce = useReducedMotion();
  const { hold, release, on } = useHold(3000);
  const [paused, setPaused] = useState(false);
  const [i, setI] = useState(0);
  const still = paused || hold;
  useEffect(() => {
    if (!reduce || still || msgs.length < 2) return;
    const t = window.setInterval(() => setI((n) => (n + 1) % msgs.length), BAND_ROTATE_MS);
    return () => window.clearInterval(t);
  }, [reduce, still, msgs.length]);
  if (!msgs.length) return null;
  // One round moves by whole sets of messages, and enough sets follow to fill a very wide screen: no gap, no jump.
  const round = Math.ceil(6 / msgs.length);
  const sets = round + Math.ceil(12 / msgs.length);
  const seconds = Math.round(BAND_SECONDS[band.speed] * Math.max(1, (round * msgs.length) / 8)); // many messages do not run faster
  return (
    <div role="region" aria-label="Announcements" data-testid="promo" data-speed={band.speed} className={still ? "bx-band bx-dark is-still" : "bx-band bx-dark"} {...on}>
      <ul className="bx-sr">{msgs.map((t, k) => <li key={k}>{t}</li>)}</ul>
      <div aria-hidden="true" className="bx-marquee" data-testid="promo-track" style={{ "--bx-shift": `${(-100 * round) / sets}%`, animationDuration: `${seconds}s` } as CSSProperties}>
        {Array.from({ length: sets }, (_, k) => (
          <span key={k} className="bx-band-set">
            {msgs.map((t, n) => <span key={n} className="bx-band-msg">{t}<svg width="16" height="16" viewBox="0 0 24 24"><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14zM5 19L15 9" fill="none" stroke={c.leaf2} strokeWidth="1.8" /></svg></span>)}
          </span>
        ))}
      </div>
      <div aria-hidden="true" className="bx-band-one" data-testid="promo-one"><span key={i} className="bx-band-fade">{msgs[i % msgs.length]}</span></div>
      <button type="button" className="bx-band-btn" data-testid="promo-pause" aria-label={paused ? "Play the announcements" : "Pause the announcements"} onClick={() => { setPaused(!paused); if (paused) release(); }}>
        {paused ? <PlayI /> : <PauseI />}
      </button>
    </div>
  );
}

// ---------- the Reviews panel ----------
async function fetchReviews(page: number): Promise<ReviewPage> {
  const r = await fetch(`/api/reviews?page=${page}`);
  const j = (await r.json().catch(() => ({}))) as ReviewPage & { error?: string };
  if (!r.ok) throw new Error(j.error ?? "Reviews are not available right now.");
  return j;
}

function ReviewsPanel({ site, onClose }: { site: SiteContent; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<ReviewPage | null>(null);
  const [items, setItems] = useState<SiteReview[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const take = useCallback((page: number, j: ReviewPage) => {
    setData(j);
    setError("");
    setItems((x) => (page === 1 ? j.items : [...x, ...j.items.filter((n) => !x.some((o) => o.id === n.id))]));
  }, []);
  const fail = useCallback((e: unknown) => setError(e instanceof Error ? e.message : "Reviews are not available right now."), []);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    fetchReviews(1).then((j) => take(1, j), fail).finally(() => setBusy(false));
  }, [take, fail]);
  const more1 = () => {
    const next = (data?.page ?? 1) + 1;
    setBusy(true);
    fetchReviews(next).then((j) => take(next, j), fail).finally(() => setBusy(false));
  };
  const average = data?.average ?? site.reviews.average;
  const count = data?.count ?? site.reviews.count;
  const more = data ? data.page * data.pageSize < data.count : false;
  const google = site.social.googleReviews;
  return (
    <dialog
      ref={ref}
      className="bx-rpanel"
      aria-labelledby="reviews-panel-h"
      data-testid="reviews-panel"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
    >
      <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
        <div style={{ padding: "16px 18px 12px", borderBottom: `1px solid ${c.line}`, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <h2 id="reviews-panel-h" className="bx-display" style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>What customers say</h2>
            <button type="button" aria-label="Close reviews" onClick={() => ref.current?.close()} style={{ width: 44, height: 44, borderRadius: 999, border: `1px solid ${c.line}`, background: c.white, fontSize: 20, lineHeight: 1, color: c.ink }}>×</button>
          </div>
          {average !== null && count > 0 ? <RatingLine average={average} count={count} /> : !busy && !error && <p style={{ margin: 0, fontSize: 14, color: c.grey7 }}>No reviews yet.</p>}
        </div>
        <div className="bx-rpanel-list" data-testid="reviews-list" tabIndex={0} aria-label="Reviews" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "14px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
          {items.map((r) => <ReviewCard key={r.id} r={r} />)}
          {error && <p role="alert" style={{ margin: 0, fontSize: 14 }}>{error}</p>}
          {busy && <p role="status" style={{ margin: 0, fontSize: 14, color: c.grey7 }}>Loading reviews…</p>}
          {more && !busy && (
            <button type="button" onClick={more1} style={{ alignSelf: "center", height: 44, padding: "0 18px", borderRadius: 999, border: `1px solid ${c.line}`, background: c.white, color: c.ink, fontWeight: 700 }}>Show more reviews</button>
          )}
        </div>
        {google && (
          <div className="bx-rpanel-foot" style={{ padding: "12px 18px 16px", borderTop: `1px solid ${c.line}` }}>
            <a href={google} target="_blank" rel="noopener noreferrer" data-testid="write-review" style={{ height: 48, borderRadius: 999, background: c.sand, color: c.ink, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>
              Write a review on Google ↗<span className="bx-sr"> (opens in a new tab)</span>
            </a>
          </div>
        )}
      </div>
    </dialog>
  );
}

/** A button that opens the Reviews panel (server pages use it). */
export function OpenReviewsButton({ children, style, testId }: { children: ReactNode; style?: CSSProperties; testId?: string }) {
  const open = useOpenReviews();
  return (
    <button type="button" onClick={open} aria-haspopup="dialog" data-testid={testId} style={{ height: 44, padding: "0 18px", borderRadius: 999, border: `1px solid ${c.line}`, background: c.white, color: c.ink, fontWeight: 700, fontSize: 14, cursor: "pointer", ...style }}>
      {children}
    </button>
  );
}
