import type { Kind } from "../../content/shop.config.ts";

/** One OPS product (a sellable size). Every number comes from OPS. */
export interface Variant {
  id: string;
  sku: string;
  size: string;
  price: number;
  available: number;
  /** Nearest-expiry batch that has stock (YYYY-MM-DD), or null when nothing is in stock. */
  bestBefore: string | null;
}

/** A shop product: all sizes of one name in one category (D71 grouping rule). */
export interface Photo {
  src: string;
  alt: string;
}

export interface ShopItem {
  slug: string;
  name: string;
  cat: string;
  catLabel: string;
  kind: Kind | null;
  description: string | null;
  variants: Variant[];
  /** Photos, main one first (OPS → Products → Photos, else files in public/products). Empty: the illustration. */
  photos: Photo[];
  ingredients: string | null;
  howToUse: string | null;
  /** When its newest size was added in OPS. */
  addedAt: string;
  /** Position in the catalogue, used for the repeating tints and patterns. */
  index: number;
}

export type PayMethod = "UPI" | "CARD" | "NETBANKING";

export interface BagLine {
  productId: string;
  quantity: number;
}

export interface PricedLine {
  id: string;
  slug: string;
  name: string;
  size: string;
  price: number;
  available: number;
  kind: Kind | null;
  cat: string;
  index: number;
  photo?: string;
}

export interface OrderView {
  id: string;
  number: string;
  placedAt: string;
  status: string;
  paymentStatus: "UNPAID" | "PARTIAL" | "PAID";
  items: { name: string; size: string; quantity: number; price: number }[];
  total: number;
  steps: { label: string; done: boolean }[];
  cancelled: boolean;
}

