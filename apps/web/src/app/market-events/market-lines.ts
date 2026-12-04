import api from "@/lib/api";

/** One product batch at a market day (GET /farmer-market/market-days/:id/stock-lines). */
export interface MarketLine {
  productId: string;
  productName: string;
  variantOrSize: string;
  batchId: string;
  batchNumber: string;
  sent: number;
  sold: number;
  pending: number;
  gift: number;
  sample: number;
  damage: number;
  returned: number;
  remaining: number;
  unaccounted: boolean;
}

export async function loadMarketLines(marketDayId: string): Promise<MarketLine[]> {
  const res = await api.get(`/farmer-market/market-days/${marketDayId}/stock-lines`);
  const data = res.data?.data;
  return Array.isArray(data) ? data : [];
}

export function apiError(error: unknown, fallback = "Something went wrong.") {
  const message = (
    error as { response?: { data?: { message?: string | string[] } } }
  )?.response?.data?.message;
  if (Array.isArray(message)) return message.join(", ");
  return message || fallback;
}
