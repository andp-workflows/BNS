import "server-only";

import { cookies } from "next/headers";

import { buildCatalogue, withPhotos } from "../catalogue.ts";
import type { OpsBatch, OpsProduct } from "../catalogue.ts";
import { todayIst } from "../format.ts";
import { photosOf } from "../photos.ts";
import type { PayMethod, ShopItem } from "../types.ts";
import { cached } from "./cache.ts";
import { availability } from "./checkout.ts";
import { OpsClient } from "./ops.ts";
import { seal, unseal } from "./seal.ts";
import { getSiteContent } from "./site.ts";

export const opsBase = () => (process.env.SHOP_OPS_API_URL ?? "http://localhost:4000").replace(/\/+$/, "");

// ---------- one process-wide state (survives hot reload) ----------
function createState() {
  const ops = new OpsClient({ base: opsBase(), email: process.env.SHOP_OPS_EMAIL ?? "", password: process.env.SHOP_OPS_PASSWORD ?? "" });
  const products = cached(45_000, () => ops.get<OpsProduct[]>("/products?active=true&website=true"));
  const batches = cached(45_000, () => ops.get<OpsBatch[]>("/batches"));
  const stock = cached(20_000, async () => availability(ops, (await products()).map((p) => p.id)));
  return { ops, products, batches, stock };
}
const g = globalThis as unknown as { __bhiniShop?: ReturnType<typeof createState> };
export const state = () => (g.__bhiniShop ??= createState());

export async function getCatalogue(): Promise<ShopItem[]> {
  const s = state();
  const [products, stock, batches, content] = await Promise.all([s.products(), s.stock(), s.batches(), getSiteContent()]);
  return withPhotos(buildCatalogue(products, stock, batches, todayIst()), content.productPhotos, photosOf);
}

/** After an order or a payment, the next page shows fresh stock. */
export function dropStock() {
  state().stock.drop();
  state().batches.drop();
}

// ---------- cookies ----------
const secret = () => process.env.SHOP_SESSION_SECRET ?? "";
const cookieOptions = (maxAgeSec: number) => ({
  httpOnly: true,
  secure: process.env.SHOP_COOKIE_SECURE !== "0",
  sameSite: "lax" as const,
  path: "/",
  maxAge: maxAgeSec,
});

const ORDERS = "bhini_orders";
const ORDERS_TTL = 7 * 24 * 3600;
export interface OwnOrder {
  id: string;
  method: PayMethod;
}
/** Orders placed on this device: the only way to open /order/[id] and /pay/[id] without the phone number. */
export async function readOwnOrders(): Promise<OwnOrder[]> {
  const value = (await cookies()).get(ORDERS)?.value;
  return value ? (unseal<OwnOrder[]>(value, secret()) ?? []) : [];
}
export async function rememberOrder(o: OwnOrder) {
  const list = [o, ...(await readOwnOrders()).filter((x) => x.id !== o.id)].slice(0, 10);
  (await cookies()).set(ORDERS, seal(list, secret(), ORDERS_TTL * 1000), cookieOptions(ORDERS_TTL));
}
