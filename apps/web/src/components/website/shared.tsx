"use client";

import { ArrowDown, ArrowUp, ExternalLink, GripVertical, Star } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Banner, Button, Card, Icon, cx, useToast } from "@bhini/ui";

/**
 * TASK-23: building blocks of Settings → Website. One card per section with its own Save, a "Saved" toast,
 * an unsaved-changes guard and a "View on website ↗" link. Lists reorder by drag (mouse) and by the
 * Up / Down buttons (keyboard and touch).
 */

// ---------- types (the /website view) ----------
export interface Brand { displayName: string; tagline: string; email: string; phone: string; whatsapp: string; address: string; mapUrl: string }
export interface Social { instagram: string; facebook: string; googleReviews: string; youtube: string }
export interface Band { enabled: boolean; speed: "slow" | "normal" | "fast"; messages: { text: string; visible: boolean }[] }
export interface Story { title: string; intro: string; story: string; howWeMake: string; storyHeading: string; makeHeading: string; pictures: SectionPicture[] }
/** A picture inside a card: uploaded first, saved with the card. */
export interface SectionPicture { id: string; alt: string; caption: string }
export interface Hero { label: string; headline: string; text: string; button1: string; link1: string; button2: string; link2: string; images: SectionPicture[]; productId: string; storyLabel: string; storyTitle: string; storyLink: string; featureTitle: string; featureText: string }
export interface Carousel { enabled: boolean; title: string; pick: "auto" | "newest" | "featured"; productIds: string[]; speed: "slow" | "normal" | "fast" }
export interface Headings { categories: string; freshLabel: string; fresh: string; reviews: string; gallery: string }
export interface FooterContent { trust: { title: string; text: string }[]; note: string }
export interface Seo { title: string; description: string; image: SectionPicture | null }
export interface Policy { title: string; body: string; updatedOn: string | null }
export type PolicySlug = "shipping" | "refund" | "privacy" | "terms";
export interface Person { id: string; name: string; role: string; bio: string; quote: string; photoId: string | null; morePhotoIds: string[]; visible: boolean; sortOrder: number }
export interface Picture { id: string; mediaId: string; caption: string; alt: string; visible: boolean; sortOrder: number; width: number | null; height: number | null; size: number | null }
export interface Review { id: string; name: string; productId: string | null; product: string | null; sku: string | null; stars: number; text: string; reviewedOn: string; source: string; visible: boolean; featured: boolean }
export interface Faq { id: string; question: string; answer: string; visible: boolean; sortOrder: number }
export interface WebsiteView {
  brand: Brand;
  social: Social;
  band: Band;
  story: Story;
  founders: { heading: string };
  gallery: { onStory: boolean; onHome: boolean };
  policies: Record<PolicySlug, Policy>;
  hero: Hero;
  carousel: Carousel;
  headings: Headings;
  footer: FooterContent;
  seo: Seo;
  people: Person[];
  pictures: Picture[];
  reviews: Review[];
  reviewStats: { count: number; average: number | null };
  faqs: Faq[];
  limits: { founders: number; gallery: number; featured: number; imageBytes: number; heroImages: number; storyImages: number; personPhotos: number; carousel: number };
}
/** What a save answers: the stored value plus an optional no-market warning (D86). */
export interface Saved<T> { data: T; warning: string | null }

// ---------- helpers ----------
const API = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
const SHOP = (process.env.NEXT_PUBLIC_SHOP_URL ?? "").replace(/\/+$/, "");
export const mediaUrl = (id: string) => `${API}/public/media/${id}`;
export const shopUrl = (path: string) => (SHOP ? `${SHOP}${path}` : "");

export function errorText(err: unknown) {
  const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(m) ? m.join(" ") : m || "Could not save. Please try again.";
}
export const unwrap = <T,>(r: { data?: { data?: T } }) => r.data?.data as T;
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
/** Market words the website must not show (TASK-21, D86): the same rule as the shop test. */
export const MARKET = /\b(farmers?'?|market|markets|stall|stalls|venue|venues)\b/i;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MB = 1024 * 1024;
/** Checks a picture before it is sent: JPG, PNG or WebP, at most `max` bytes. */
export function pictureProblem(f: File, max: number) {
  if (!IMAGE_TYPES.includes(f.type)) return "Choose a JPG, PNG or WebP picture.";
  if (f.size > max) return `That picture is ${(f.size / MB).toFixed(1)} MB: the limit is ${Math.round(max / MB)} MB. Make it smaller and try again.`;
  return "";
}

// ---------- unsaved changes ----------
const DirtyCtx = createContext<(key: string, dirty: boolean) => void>(() => undefined);

/** Wraps the tab: warns before leaving the page while any card has unsaved changes. */
export function DirtyGuard({ children, onChange }: { children: ReactNode; onChange?: (keys: string[]) => void }) {
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const mark = useCallback((key: string, d: boolean) => {
    setDirty((s) => {
      if (s.has(key) === d) return s;
      const n = new Set(s);
      if (d) n.add(key);
      else n.delete(key);
      return n;
    });
  }, []);
  useEffect(() => {
    onChange?.([...dirty]);
    if (!dirty.size) return;
    const stop = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [dirty, onChange]);
  return <DirtyCtx.Provider value={mark}>{children}</DirtyCtx.Provider>;
}
export function useDirty(key: string, dirty: boolean) {
  const mark = useContext(DirtyCtx);
  useEffect(() => {
    mark(key, dirty);
    return () => mark(key, false);
  }, [key, dirty, mark]);
}

/** Form state of one card: the saved value, the edited copy, dirty, save with toast and warning. */
export function useSectionForm<T>(key: string, saved: T) {
  const [base, setBase] = useState(saved);
  const [form, setForm] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const toast = useToast();
  const dirty = !same(base, form);
  useDirty(key, dirty);
  const save = async (send: (v: T) => Promise<Saved<T>>, label = "Saved") => {
    setBusy(true);
    setError("");
    try {
      const r = await send(form);
      setBase(r.data);
      setForm(r.data);
      setWarning(r.warning);
      toast(label);
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { form, setForm, dirty, busy, error, setError, warning, setWarning, save, reset: () => setForm(base) };
}

// ---------- the card ----------
export function SectionCard({
  id,
  title,
  description,
  view,
  children,
  footer,
  dirty,
  error,
  warning,
}: {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  /** Shop path for "View on website ↗". */
  view?: string;
  children: ReactNode;
  footer?: ReactNode;
  dirty?: boolean;
  error?: string;
  warning?: string | null;
}) {
  const link = view ? shopUrl(view) : "";
  return (
    <Card id={`website-${id}`} data-testid={`website-${id}`} className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
          {description && <p className="mt-1 text-sm text-grey-600">{description}</p>}
        </div>
        <div className="flex items-center gap-3">
          {dirty && <span data-testid={`dirty-${id}`} className="rounded-full bg-sand-100 px-2.5 py-1 text-xs font-semibold text-ink">Unsaved changes</span>}
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-leaf-700 underline-offset-2 hover:underline">
              View on website <Icon icon={ExternalLink} size={14} /><span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </div>
      </div>
      {warning && <Banner tone="warning" title="Check the wording">{warning}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {children}
      {footer && <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">{footer}</div>}
    </Card>
  );
}

export function SaveBar({ dirty, busy, onSave, onReset, label = "Save" }: { dirty: boolean; busy: boolean; onSave: () => void; onReset: () => void; label?: string }) {
  return (
    <>
      <Button onClick={onSave} loading={busy} disabled={!dirty}>{label}</Button>
      {dirty && <Button variant="ghost" onClick={onReset} disabled={busy}>Undo changes</Button>}
      {!dirty && <span className="text-xs text-grey-600">All changes saved.</span>}
    </>
  );
}

// ---------- reorder ----------
/** Moves item `from` to `to` (a copy). */
export function move<T>(list: T[], from: number, to: number) {
  const out = [...list];
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x);
  return out;
}

/** A list that reorders by drag (desktop) or Up / Down (keyboard, touch). */
export function Reorderable<T>({
  items,
  keyOf,
  onMove,
  render,
  label,
}: {
  items: T[];
  keyOf: (x: T) => string;
  onMove: (from: number, to: number) => void;
  render: (x: T, i: number) => ReactNode;
  label: (x: T) => string;
}) {
  const drag = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  return (
    <ol className="space-y-2">
      {items.map((x, i) => (
        <li
          key={keyOf(x)}
          draggable
          onDragStart={(e) => {
            drag.current = i;
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(i);
          }}
          onDragLeave={() => setOver(null)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(null);
            if (drag.current !== null && drag.current !== i) onMove(drag.current, i);
            drag.current = null;
          }}
          className={cx("flex items-start gap-2 rounded-[14px] border bg-white p-2", over === i ? "border-leaf-700" : "border-line")}
        >
          <span className="mt-3 hidden cursor-grab text-grey-600 min-[601px]:block" aria-hidden="true"><Icon icon={GripVertical} size={18} /></span>
          <div className="min-w-0 flex-1">{render(x, i)}</div>
          <div className="flex shrink-0 flex-col">
            <button type="button" aria-label={`Move ${label(x)} up`} disabled={i === 0} onClick={() => onMove(i, i - 1)} className="grid size-11 place-items-center rounded-[12px] text-ink hover:bg-paper disabled:opacity-30"><Icon icon={ArrowUp} size={18} /></button>
            <button type="button" aria-label={`Move ${label(x)} down`} disabled={i === items.length - 1} onClick={() => onMove(i, i + 1)} className="grid size-11 place-items-center rounded-[12px] text-ink hover:bg-paper disabled:opacity-30"><Icon icon={ArrowDown} size={18} /></button>
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------- stars ----------
/** sand-500 fill, ink outline; always with words ("4 out of 5"). */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} strokeWidth={1.6} className={cx("text-ink", n <= Math.round(value) ? "fill-sand-500" : "fill-white")} aria-hidden="true" />
      ))}
    </span>
  );
}

export function StarsInput({ value, onChange, id }: { value: number; onChange: (n: number) => void; id?: string }) {
  return (
    <div role="radiogroup" aria-labelledby={id} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} out of 5`}
          onClick={() => onChange(n)}
          className="grid size-11 place-items-center rounded-[12px] hover:bg-paper"
        >
          <Star size={24} strokeWidth={1.6} className={cx("text-ink", n <= value ? "fill-sand-500" : "fill-white")} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
