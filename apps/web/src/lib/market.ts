import api from "@/lib/api";
import { apiError } from "@/lib/money";

/** The farmers market in her words (TASK-27, docs/GLOSSARY.md). */
export type DayStatus = "DRAFT" | "LOCKED" | "CLOSED";
export const DAY_STATUS: Record<DayStatus, { label: string; tone: "neutral" | "success" | "info" }> = {
  DRAFT: { label: "Planning", tone: "neutral" },
  LOCKED: { label: "Market is on", tone: "success" },
  CLOSED: { label: "Closed", tone: "info" },
};

export interface Car {
  id: string;
  name: string;
  closedAt: string | null;
  closeNote: string | null;
  openPreOrders: number;
  /** Still to be loaded for its pre-orders. */
  toLoad: number;
  inCar: number;
}
export interface PickupPoint {
  id: string;
  name: string;
  pickupTime: string | null;
  routeId: string;
  openPreOrders: number;
}
export interface BoardProduct {
  productId: string;
  label: string;
  price: number;
  cap: number | null;
  listed: boolean;
  inStock: number;
  preOrdered: number;
  left: number;
  soldOut: boolean;
  runningLow: boolean;
}
export interface PreOrder {
  id: string;
  customerName: string;
  customerPhone: string | null;
  pickupPointId: string | null;
  pickupPoint: string | null;
  pickupTime: string | null;
  routeId: string | null;
  car: string | null;
  status: "OPEN" | "COMPLETED" | "CANCELLED";
  cancelReason: string | null;
  note: string | null;
  handedOverAt: string | null;
  items: { productId: string; label: string; quantity: number; unitPrice: number; amount: number }[];
  amount: number;
  due: number;
  upiPending: number;
}
export interface Board {
  day: { id: string; marketDate: string; name: string; status: DayStatus };
  routes: Car[];
  pickupPoints: PickupPoint[];
  products: BoardProduct[];
  preOrders: PreOrder[];
  counts: { preOrders: number; open: number; handedOver: number; noPickupPoint: number; noPhone: number };
}

export const FM = "/farmer-market";
export const dayUrl = (id: string) => `${FM}/market-days/${id}`;

/** "Sat 02-01-2027" */
export { dayDmy as dayName } from "@bhini/ui";
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Opens an A4 sheet in a new tab, ready to print. */
export async function openSheet(path: string) {
  const res = await api.get(path, { responseType: "blob" });
  const url = URL.createObjectURL(new Blob([res.data as BlobPart], { type: "text/html" }));
  window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** The car and pickup point this phone works at, remembered per market day. */
export interface Stop {
  routeId: string;
  pickupPointId: string;
}
const stopKey = (dayId: string) => `bhini-market-stop:${dayId}`;
export function readStop(dayId: string): Stop | null {
  try {
    return JSON.parse(window.localStorage.getItem(stopKey(dayId)) ?? "null") as Stop | null;
  } catch {
    return null;
  }
}
export function saveStop(dayId: string, stop: Stop | null) {
  try {
    if (stop) window.localStorage.setItem(stopKey(dayId), JSON.stringify(stop));
    else window.localStorage.removeItem(stopKey(dayId));
  } catch {
    /* storage blocked: the choice lasts for this page only */
  }
}

export { apiError };
