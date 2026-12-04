import "server-only";

import { isUuid } from "../rules.ts";
import type { OrderView, PayMethod } from "../types.ts";
import { readOwnOrders, state } from "./app.ts";
import { toOrderView, type OpsOrder } from "./checkout.ts";
import { OpsError, OpsUnreachable } from "./ops.ts";

export type OwnOrderResult = { kind: "ok"; order: OrderView; method: PayMethod } | { kind: "none" } | { kind: "down" };

/** An order placed on this device. Anyone else needs the mobile number and the order number (Track my order). */
export async function loadOwnOrder(id: string): Promise<OwnOrderResult> {
  if (!isUuid(id)) return { kind: "none" };
  const own = (await readOwnOrders()).find((o) => o.id === id);
  if (!own) return { kind: "none" };
  try {
    return { kind: "ok", order: toOrderView(await state().ops.get<OpsOrder>(`/orders/${id}`)), method: own.method };
  } catch (e) {
    if (e instanceof OpsUnreachable) return { kind: "down" };
    if (e instanceof OpsError) return { kind: "none" };
    throw e;
  }
}
