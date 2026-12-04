import type { OpsProduct } from "../catalogue.ts";

/** Product ids the shop may sell right now: active, approved, website on, price above 0. */
export function applyPriceGuard(products: OpsProduct[]): Set<string> {
  return new Set(
    products
      .filter((p) => p.isActive && p.isWebsiteAvailable && p.approvalStatus === "APPROVED" && Number(p.sellingPrice) > 0)
      .map((p) => p.id),
  );
}
