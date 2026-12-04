"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { inr, items } from "@/lib/format";
import type { PricedLine } from "@/lib/types";

/**
 * Device-only state: bag (product ids and quantities, nothing else), wishlist and recently viewed.
 * localStorage may be missing or blocked, so every access is guarded and the app works without it.
 */
function deviceStore<T>(key: string, empty: T, clean: (v: unknown) => T) {
  let value = empty;
  let loaded = false;
  const subs = new Set<() => void>();
  const load = () => {
    if (loaded || typeof window === "undefined") return;
    loaded = true;
    try {
      value = clean(JSON.parse(localStorage.getItem(key) ?? "null"));
    } catch {
      /* private mode or blocked storage */
    }
  };
  const emit = () => subs.forEach((f) => f());
  if (typeof window !== "undefined")
    window.addEventListener("storage", (e) => {
      if (e.key !== key) return;
      loaded = false;
      value = empty;
      load();
      emit();
    });
  return {
    get: () => {
      load();
      return value;
    },
    server: () => empty,
    set: (next: T) => {
      loaded = true;
      value = next;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* keep it in memory */
      }
      emit();
    },
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
}

type BagMap = Readonly<Record<string, number>>;
const EMPTY_BAG: BagMap = {};
const EMPTY_LIST: readonly string[] = [];
const strings = (v: unknown, max: number): readonly string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length < 120).slice(0, max) : EMPTY_LIST;

const bagStore = deviceStore<BagMap>("bhini.bag", EMPTY_BAG, (v) => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return EMPTY_BAG;
  return Object.fromEntries(Object.entries(v).filter(([k, n]) => /^[0-9a-f-]{36}$/i.test(k) && Number.isInteger(n) && (n as number) > 0 && (n as number) < 100)) as BagMap;
});
const wishStore = deviceStore<readonly string[]>("bhini.wish", EMPTY_LIST, (v) => strings(v, 200));
const recentStore = deviceStore<readonly string[]>("bhini.recent", EMPTY_LIST, (v) => strings(v, 12));

export const useBagMap = () => useSyncExternalStore(bagStore.subscribe, bagStore.get, bagStore.server);
export const useWishlist = () => useSyncExternalStore(wishStore.subscribe, wishStore.get, wishStore.server);
export const useRecent = () => useSyncExternalStore(recentStore.subscribe, recentStore.get, recentStore.server);

export function toggleWish(slug: string) {
  const w = wishStore.get();
  wishStore.set(w.includes(slug) ? w.filter((s) => s !== slug) : [slug, ...w]);
}
export function rememberViewed(slug: string) {
  recentStore.set([slug, ...recentStore.get().filter((s) => s !== slug)].slice(0, 12));
}

interface BagApi {
  bag: BagMap;
  count: number;
  total: number;
  /** False until every line's price has come back from OPS. */
  priced: boolean;
  lines: (PricedLine & { qty: number })[];
  setQty: (line: PricedLine, qty: number) => void;
  applyStock: (stock: { productId: string; available: number }[]) => void;
  clear: () => void;
  say: (text: string) => void;
  refresh: () => Promise<void>;
}
const Ctx = createContext<BagApi | null>(null);
export function useBag() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useBag needs BagProvider");
  return v;
}

export function BagProvider({ children }: { children: React.ReactNode }) {
  const bag = useBagMap();
  const [known, setKnown] = useState<Record<string, PricedLine>>({});
  const [message, setMessage] = useState("");
  const ids = useMemo(() => Object.keys(bag).sort(), [bag]);
  const idKey = ids.join(",");

  const refresh = useCallback(async () => {
    const want = Object.keys(bagStore.get());
    if (!want.length) return;
    try {
      const r = await fetch("/api/bag", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: want }) });
      if (!r.ok) return;
      const { lines } = (await r.json()) as { lines: PricedLine[] };
      setKnown((k) => ({ ...k, ...Object.fromEntries(lines.map((l) => [l.id, l])) }));
      // A product that left the shop leaves the bag; more than is available is brought down.
      const left = new Map(lines.map((l) => [l.id, l.available]));
      const now = bagStore.get();
      const next: Record<string, number> = {};
      let changed = false;
      for (const [id, q] of Object.entries(now)) {
        if (!want.includes(id)) { next[id] = q; continue; }
        const n = Math.min(q, left.get(id) ?? 0);
        if (n !== q) changed = true;
        if (n > 0) next[id] = n;
      }
      if (changed) {
        bagStore.set(next);
        setMessage("Your bag was updated to what is in stock.");
      }
    } catch {
      /* offline: keep what we have */
    }
  }, []);

  useEffect(() => {
    async function run() {
      await refresh();
    }
    void run();
  }, [idKey, refresh]);

  const api = useMemo<BagApi>(() => {
    const lines = Object.entries(bag).flatMap(([id, qty]) => (known[id] ? [{ ...known[id], qty }] : []));
    const count = Object.values(bag).reduce((a, q) => a + q, 0);
    return {
      bag,
      count,
      total: Math.round(lines.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100,
      priced: lines.length === Object.keys(bag).length,
      lines,
      setQty: (line, qty) => {
        const n = Math.max(0, Math.min(qty, line.available, 99));
        const next: Record<string, number> = { ...bagStore.get() };
        if (n) next[line.id] = n;
        else delete next[line.id];
        setKnown((k) => ({ ...k, [line.id]: line }));
        bagStore.set(next);
        const c = Object.values(next).reduce((a, q) => a + q, 0);
        setMessage(n ? `${line.name}, ${n} in bag. ${items(c)} in total.` : `${line.name} removed from bag. ${items(c)} in total.`);
      },
      applyStock: (stock) => {
        const next: Record<string, number> = { ...bagStore.get() };
        for (const s of stock) {
          if (!(s.productId in next)) continue;
          const n = Math.min(next[s.productId], s.available);
          if (n > 0) next[s.productId] = n;
          else delete next[s.productId];
        }
        setKnown((k) => {
          const out = { ...k };
          for (const s of stock) if (out[s.productId]) out[s.productId] = { ...out[s.productId], available: s.available };
          return out;
        });
        bagStore.set(next);
      },
      clear: () => bagStore.set({}),
      say: setMessage,
      refresh,
    };
  }, [bag, known, refresh]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div aria-live="polite" role="status" className="bx-sr" data-testid="bag-live">{message}</div>
    </Ctx.Provider>
  );
}

export const bagLabel = (count: number, total: number, priced: boolean) => (priced ? `${items(count)} · ${inr(total)}` : items(count));
