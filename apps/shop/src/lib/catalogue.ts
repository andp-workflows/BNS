/** Pure catalogue rules: OPS products → shop items, and the filters. Used by the bridge and the browser. */
import { categories, routines } from "../../content/shop.config.ts";
import type { Photo, PricedLine, ShopItem, Variant } from "./types.ts";

export interface OpsProduct {
  id: string;
  sku: string;
  productName: string;
  variantOrSize: string;
  category: string | null;
  description?: string | null;
  ingredients?: string | null;
  howToUse?: string | null;
  createdAt?: string;
  sellingPrice: string | number;
  isActive: boolean;
  isWebsiteAvailable: boolean;
  approvalStatus: string;
  packWeightValue?: string | number | null;
}
export interface OpsAvailability {
  productId: string;
  available: number;
}
export interface OpsBatch {
  productId: string;
  expiryDate: string;
  currentQuantity: string | number;
}

export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "product";

export function categoryOf(opsCategory: string | null, name: string) {
  return categories.find((c) => c.match(opsCategory ?? "", name)) ?? null;
}

/** Nearest expiry among batches that have stock and are not expired. */
export function bestBeforeByProduct(batches: OpsBatch[], today: string) {
  const out = new Map<string, string>();
  for (const b of batches) {
    const day = b.expiryDate.slice(0, 10);
    if (Number(b.currentQuantity) <= 0 || day < today) continue;
    const cur = out.get(b.productId);
    if (!cur || day < cur) out.set(b.productId, day);
  }
  return out;
}

/** Sizes sort by the number in the size ("45 g" before "180 g"), then by name. */
function sizeRank(size: string, weight: unknown) {
  const w = Number(weight);
  if (weight != null && Number.isFinite(w) && w > 0) return w;
  const m = size.match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : 0;
}

/**
 * Grouping rule: OPS stores each size as its own product. Products with the same name and shop
 * category become one shop product with a size selector. Only products OPS allows on the website
 * (active, approved, website on) with a price above 0 are sold.
 */
export function buildCatalogue(products: OpsProduct[], availability: OpsAvailability[], batches: OpsBatch[], today: string): ShopItem[] {
  const avail = new Map(availability.map((a) => [a.productId, Math.max(0, Math.floor(Number(a.available)))]));
  const bb = bestBeforeByProduct(batches, today);
  const groups = new Map<string, { item: ShopItem; ranked: { v: Variant; rank: number }[] }>();
  for (const p of products) {
    const price = Number(p.sellingPrice);
    if (!p.isActive || !p.isWebsiteAvailable || p.approvalStatus !== "APPROVED" || !(price > 0)) continue;
    const cat = categoryOf(p.category, p.productName);
    const key = `${p.productName.trim().toLowerCase()}|${cat?.slug ?? ""}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        item: {
          slug: slugify(p.productName), name: p.productName.trim(), cat: cat?.slug ?? "other", catLabel: cat?.chip ?? "Other",
          kind: cat ? cat.kind(p.productName) : null, description: p.description?.trim() || null, variants: [], photos: [], ingredients: null, howToUse: null, addedAt: "", index: 0,
        },
        ranked: [],
      };
      groups.set(key, g);
    }
    g.item.description ??= p.description?.trim() || null;
    g.item.ingredients ??= p.ingredients?.trim() || null;
    g.item.howToUse ??= p.howToUse?.trim() || null;
    if ((p.createdAt ?? "") > g.item.addedAt) g.item.addedAt = p.createdAt!;
    g.ranked.push({
      v: { id: p.id, sku: p.sku, size: p.variantOrSize, price, available: avail.get(p.id) ?? 0, bestBefore: bb.get(p.id) ?? null },
      rank: sizeRank(p.variantOrSize, p.packWeightValue),
    });
  }
  const seen = new Set<string>();
  const order = new Map(categories.map((c, i) => [c.slug, i]));
  return [...groups.values()]
    .map(({ item, ranked }) => ({ ...item, variants: ranked.sort((a, b) => a.rank - b.rank || a.v.size.localeCompare(b.v.size)).map((r) => r.v) }))
    .sort((a, b) => (order.get(a.cat) ?? 99) - (order.get(b.cat) ?? 99) || a.name.localeCompare(b.name))
    .map((item, index) => {
      let slug = item.slug;
      if (seen.has(slug)) slug = `${slug}-${item.cat}`;
      for (let n = 2; seen.has(slug); n++) slug = `${item.slug}-${item.cat}-${n}`;
      seen.add(slug);
      return { ...item, slug, index };
    });
}

/** The size a card shows: the first one in stock, else the first. */
export const defaultVariant = (item: ShopItem, pick?: (v: Variant) => boolean): Variant =>
  (pick && (item.variants.find((v) => pick(v) && v.available > 0) ?? item.variants.find(pick))) ||
  (item.variants.find((v) => v.available > 0) ?? item.variants[0]);

/** Keeps the order, with what can be bought now in front. */
export const inStockFirst = (list: ShopItem[]) => [...list].sort((a, b) => Number(b.variants.some((v) => v.available > 0)) - Number(a.variants.some((v) => v.available > 0)));

/** "Our products": the whole shop, a turn per category, in stock first; what "Fresh this week" shows further down comes last. */
export function carouselItems(list: ShopItem[]): ShopItem[] {
  const all = freshPicks(list, list.length);
  return inStockFirst([...all.slice(8), ...all.slice(0, 8)]);
}

/** The photos of every size of a product, in size order, without repeats; the files of public/products when there are none. */
export function withPhotos(list: ShopItem[], byProduct: Record<string, { id: string; alt: string }[]>, files: (slug: string) => string[]): ShopItem[] {
  return list.map((p) => {
    const own = new Map<string, Photo>();
    for (const v of p.variants) for (const x of byProduct[v.id] ?? []) if (!own.has(x.id)) own.set(x.id, { src: `/media/${x.id}`, alt: x.alt });
    return { ...p, photos: own.size ? [...own.values()] : files(p.slug).map((src, i) => ({ src, alt: i ? `${p.name}, picture ${i + 1}` : p.name })) };
  });
}

/** What moves on Home: the Owner's choice (Settings → Website). Picked products keep her order; none left on sale = automatic. */
export function carouselPick(list: ShopItem[], how: "auto" | "newest" | "featured", ids: string[]): ShopItem[] {
  if (how === "newest") return inStockFirst([...list].sort((a, b) => b.addedAt.localeCompare(a.addedAt)));
  if (how === "featured") {
    const picked = new Set(ids.flatMap((id) => list.find((p) => p.variants.some((v) => v.id === id)) ?? []));
    if (picked.size) return [...picked];
  }
  return carouselItems(list);
}

/** "Fresh this week": one product per category in turn, in-stock first; a fixed, repeatable order. */
export function freshPicks(list: ShopItem[], n: number): ShopItem[] {
  const byCat = new Map<string, ShopItem[]>();
  for (const p of list) byCat.set(p.cat, [...(byCat.get(p.cat) ?? []), p]);
  const queues = [...byCat.values()].map((q) => q.slice());
  const out: ShopItem[] = [];
  while (out.length < n && queues.some((q) => q.length)) for (const q of queues) { const p = q.shift(); if (p && out.length < n) out.push(p); }
  return out;
}

export type PriceBand = "u150" | "150-300" | "a300";
export const priceBands: { id: PriceBand; label: string; test: (p: number) => boolean }[] = [
  { id: "u150", label: "Under ₹150", test: (p) => p < 150 },
  { id: "150-300", label: "₹150 – ₹300", test: (p) => p >= 150 && p <= 300 },
  { id: "a300", label: "Above ₹300", test: (p) => p > 300 },
];
export type Sort = "feat" | "low" | "high" | "name";
export const sorts: { id: Sort; label: string; short: string }[] = [
  { id: "feat", label: "Featured", short: "Featured" },
  { id: "low", label: "Price: low to high", short: "Price ↑" },
  { id: "high", label: "Price: high to low", short: "Price ↓" },
  { id: "name", label: "Name", short: "Name" },
];

export interface Filters {
  cat: string;
  q: string;
  sort: Sort;
  stock: boolean;
  price: PriceBand[];
  pack: string[];
  routine: string;
  wish: boolean;
}
export const noFilters: Filters = { cat: "", q: "", sort: "feat", stock: false, price: [], pack: [], routine: "", wish: false };

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function readFilters(sp: Params): Filters {
  const cat = one(sp.cat);
  const sort = one(sp.sort) as Sort;
  return {
    cat: categories.some((c) => c.slug === cat) ? cat : "",
    q: one(sp.q).trim().slice(0, 80),
    sort: sorts.some((s) => s.id === sort) ? sort : "feat",
    stock: one(sp.stock) === "1",
    price: one(sp.price).split(",").filter((p): p is PriceBand => priceBands.some((b) => b.id === p)),
    pack: one(sp.pack).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20),
    routine: routines.some((r) => r.slug === one(sp.routine)) ? one(sp.routine) : "",
    wish: one(sp.wish) === "1",
  };
}

export function filterQuery(f: Filters): string {
  const p = new URLSearchParams();
  if (f.cat) p.set("cat", f.cat);
  if (f.q) p.set("q", f.q);
  if (f.sort !== "feat") p.set("sort", f.sort);
  if (f.stock) p.set("stock", "1");
  if (f.price.length) p.set("price", f.price.join(","));
  if (f.pack.length) p.set("pack", f.pack.join(","));
  if (f.routine) p.set("routine", f.routine);
  if (f.wish) p.set("wish", "1");
  const s = p.toString();
  return s ? `?${s}` : "";
}

export interface Shown {
  item: ShopItem;
  variant: Variant;
}

/** Every filter really filters, at size level: the card shows a size that matches all of them. */
export function applyFilters(list: ShopItem[], f: Filters, wishlist: ReadonlySet<string> = new Set()): Shown[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const routine = routines.find((r) => r.slug === f.routine);
  const out: Shown[] = [];
  for (const item of list) {
    if (f.cat && item.cat !== f.cat) continue;
    if (routine && (!routine.cats.includes(item.cat) || (routine.name && !routine.name.test(item.name)))) continue;
    if (f.wish && !wishlist.has(item.slug)) continue;
    if (words.length) {
      const hay = `${item.name} ${item.catLabel} ${item.variants.map((v) => v.size).join(" ")} ${item.description ?? ""}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) continue;
    }
    const ok = (v: Variant) =>
      (!f.stock || v.available > 0) &&
      (!f.price.length || f.price.some((id) => priceBands.find((b) => b.id === id)!.test(v.price))) &&
      (!f.pack.length || f.pack.includes(v.size));
    if (!item.variants.some(ok)) continue;
    out.push({ item, variant: defaultVariant(item, ok) });
  }
  if (f.sort === "low") out.sort((a, b) => a.variant.price - b.variant.price || a.item.index - b.item.index);
  if (f.sort === "high") out.sort((a, b) => b.variant.price - a.variant.price || a.item.index - b.item.index);
  if (f.sort === "name") out.sort((a, b) => a.item.name.localeCompare(b.item.name));
  return out;
}

/** Pack sizes offered as pills: the most common sizes in the list. */
export function packSizes(list: ShopItem[], max = 8): string[] {
  const n = new Map<string, number>();
  for (const p of list) for (const v of p.variants) n.set(v.size, (n.get(v.size) ?? 0) + 1);
  return [...n.entries()]
    .sort((a, b) => b[1] - a[1] || sizeRank(a[0], null) - sizeRank(b[0], null))
    .slice(0, max)
    .map(([s]) => s)
    .sort((a, b) => (sizeRank(a, null) || 1e9) - (sizeRank(b, null) || 1e9) || a.localeCompare(b));
}

export function priceLines(list: ShopItem[], ids: Iterable<string>): PricedLine[] {
  const want = new Set(ids);
  const out: PricedLine[] = [];
  for (const item of list)
    for (const v of item.variants)
      if (want.has(v.id))
        out.push({ id: v.id, slug: item.slug, name: item.name, size: v.size, price: v.price, available: v.available, kind: item.kind, cat: item.cat, index: item.index, photo: item.photos[0]?.src });
  return out;
}

/** "Goes well with": same category first, then the rest; never the product itself. */
export function related(list: ShopItem[], item: ShopItem, n = 4): ShopItem[] {
  const others = inStockFirst(list.filter((p) => p.slug !== item.slug));
  const same = others.filter((p) => p.cat === item.cat);
  return [...same, ...others.filter((p) => p.cat !== item.cat)].slice(0, n);
}
