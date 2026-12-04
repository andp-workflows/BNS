"use client";

import { Heart, Leaf, ShoppingBag, X } from "lucide-react";
import { ReactNode } from "react";

import { Icon } from "./brand";
import { cx, rupees } from "./cx";
import { StatusPill } from "./display";
import { QuantityStepper } from "./inputs";

/** Price (+ optional MRP struck through), tabular numbers. */
export function PriceTag({ price, mrp, size = "md" }: { price: number; mrp?: number; size?: "sm" | "md" | "lg" }) {
  const big = { sm: "text-sm", md: "text-base", lg: "text-2xl font-display font-extrabold" }[size];
  return (
    <span className="inline-flex items-baseline gap-1.5 tabular-nums">
      <b className={cx("text-ink", big)}>{rupees(price, 0)}</b>
      {mrp && mrp > price && <s className="text-xs text-grey-600">{rupees(mrp, 0)}</s>}
    </span>
  );
}

/** "Best before …" from the nearest batch expiry with stock. */
export function FreshnessBadge({ bestBefore }: { bestBefore: string | Date }) {
  const d = new Date(bestBefore).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-leaf-100 px-2.5 py-1 text-xs font-semibold text-ink">
      <Icon icon={Leaf} size={13} className="text-leaf-700" />
      Best before {d}
    </span>
  );
}

export type StockState = { kind: "in" } | { kind: "low"; left: number } | { kind: "out" };

export function stockPill(s: StockState) {
  if (s.kind === "out") return <StatusPill tone="error" size="sm">Sold out</StatusPill>;
  if (s.kind === "low") return <StatusPill tone="warning" size="sm">Only {s.left} left</StatusPill>;
  return <StatusPill tone="success" size="sm">In stock</StatusPill>;
}

/** Product card: ADD morphs into a − / + stepper once in the bag. */
export function ProductCard({
  name,
  size,
  price,
  mrp,
  image,
  stock,
  qty,
  onQty,
  wished,
  onWish,
  href,
  pattern = "leaf",
}: {
  name: string;
  size?: string;
  price: number;
  mrp?: number;
  image?: ReactNode;
  stock: StockState;
  qty: number;
  onQty: (n: number) => void;
  wished?: boolean;
  onWish?: () => void;
  href?: string;
  pattern?: "leaf" | "grain" | "tri";
}) {
  const pat = { leaf: "bh-leaf", grain: "bh-grain", tri: "bh-tri" }[pattern];
  const max = stock.kind === "low" ? stock.left : stock.kind === "out" ? 0 : undefined;
  return (
    <article className="bh-lift flex flex-col overflow-hidden rounded-[22px] border border-line bg-white">
      <div className={cx("relative grid h-[150px] place-items-center bg-sand-100 @tablet:h-[190px]", pat)}>
        {image}
        <span className="absolute left-2.5 top-2.5">{stockPill(stock)}</span>
        {onWish && (
          <button type="button" onClick={onWish} aria-pressed={wished} aria-label={wished ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`} className="absolute right-2 top-2 grid size-10 place-items-center rounded-full bg-white text-ink">
            <Icon icon={Heart} size={18} fill={wished ? "#1F1D1A" : "none"} />
          </button>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="min-w-0">
          {href ? <a href={href} className="line-clamp-2 text-sm font-bold text-ink hover:underline">{name}</a> : <p className="line-clamp-2 text-sm font-bold text-ink">{name}</p>}
          {size && <p className="text-xs text-grey-600">{size}</p>}
        </div>
        <div className="mt-auto flex items-center justify-between gap-2">
          <PriceTag price={price} mrp={mrp} />
          {qty > 0 ? (
            <span className="animate-[var(--animate-pop)]"><QuantityStepper label={`${name} quantity`} value={qty} onChange={onQty} max={max} /></span>
          ) : (
            <button type="button" disabled={stock.kind === "out"} onClick={() => onQty(1)} className="bh-press min-h-11 rounded-[12px] border border-leaf-700 px-4 text-sm font-extrabold text-leaf-700 disabled:border-line disabled:text-grey-600">
              ADD
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

/** Round category tile. */
export function CategoryTile({ label, onClick, active, icon }: { label: string; onClick?: () => void; active?: boolean; icon?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className="flex flex-col items-center gap-2 text-center">
      <span className={cx("bh-leaf grid size-[76px] place-items-center rounded-full border-2", active ? "border-leaf-700 bg-leaf-200" : "border-transparent bg-leaf-100")}>{icon}</span>
      <span className="text-xs font-semibold text-ink">{label}</span>
    </button>
  );
}

/** Filter side panel; the caller puts it in a Sheet on phone. */
export function FilterPanel({ groups, applied, onClear }: { groups: { title: string; content: ReactNode }[]; applied?: { label: string; onRemove: () => void }[]; onClear?: () => void }) {
  return (
    <div className="space-y-4">
      {applied && applied.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Applied filters">
          {applied.map((a) => (
            <button key={a.label} type="button" onClick={a.onRemove} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-leaf-200 px-3 text-xs font-semibold text-leaf-700">
              {a.label}
              <Icon icon={X} size={14} />
            </button>
          ))}
          {onClear && (
            <button type="button" onClick={onClear} className="min-h-9 px-2 text-xs font-semibold text-sand-700 underline">Clear all</button>
          )}
        </div>
      )}
      {groups.map((g) => (
        <fieldset key={g.title} className="border-b border-line pb-4 last:border-0">
          <legend className="mb-2 text-sm font-bold text-ink">{g.title}</legend>
          {g.content}
        </fieldset>
      ))}
    </div>
  );
}

/** Floating "N items · ₹total · View bag". */
export function BagBar({ count, total, onOpen }: { count: number; total: number; onOpen: () => void }) {
  if (count <= 0) return null;
  return (
    <button type="button" onClick={onOpen} className="bh-press flex min-h-14 w-full items-center justify-between gap-3 rounded-[18px] bg-ink px-5 text-white shadow-[var(--shadow-lift)]">
      <span className="flex items-center gap-2 text-sm font-semibold">
        <Icon icon={ShoppingBag} size={18} />
        {count} {count === 1 ? "item" : "items"} · <span className="tabular-nums">{rupees(total, 0)}</span>
      </span>
      <span className="font-bold">View bag</span>
    </button>
  );
}
