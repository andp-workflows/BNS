import type { BillingAdapter, StallLine } from "@bhini/ui";

import api from "@/lib/api";

import { apiError, loadMarketLines } from "./market-lines";

interface ProductRow {
  id: string;
  sellingPrice?: number | string | null;
  category?: string | null;
}

/**
 * TASK-15 WP-15D: the OPS side of the shared BillingPad. Existing OPS calls only:
 * - stall lines: GET /farmer-market/market-days/:id/stock-lines (same as the old walk-in panel);
 * - price and category for each tile: GET /products (stock-lines carries neither; read-only);
 * - sale: POST /farmer-market/market-days/:id/walk-in with the same payload shape as before.
 * The server still prices the sale, checks stock (no oversell), names pending customers (D17)
 * and refuses sales unless the day is LOCKED. No gateway UPI QR in OPS: UPI is a manual confirm.
 */
export const opsBillingAdapter: BillingAdapter = {
  async loadStockLines(marketDayId: string): Promise<StallLine[]> {
    const [lines, productsResponse] = await Promise.all([loadMarketLines(marketDayId), api.get("/products")]);
    const rows: ProductRow[] = Array.isArray(productsResponse.data?.data) ? productsResponse.data.data : [];
    const byId = new Map(rows.map((p) => [p.id, p]));
    return lines.map((l) => {
      const p = byId.get(l.productId);
      return {
        productId: l.productId,
        batchId: l.batchId,
        name: l.productName,
        size: l.variantOrSize,
        batchNumber: l.batchNumber,
        category: p?.category?.trim() || "Other",
        price: Number(p?.sellingPrice ?? 0),
        remaining: l.remaining,
      };
    });
  },

  async submitWalkIn(marketDayId, payload) {
    await api.post(`/farmer-market/market-days/${marketDayId}/walk-in`, payload);
  },

  errorText(err: unknown) {
    return apiError(err, "Could not save the sale.");
  },
};
