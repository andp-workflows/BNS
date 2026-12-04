import type { MetadataRoute } from "next";

import { categories, policies } from "../../content/shop.config";
import { getCatalogue } from "@/lib/server/app";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.SHOP_PUBLIC_URL ?? "http://localhost:5100").replace(/\/+$/, "");
  const products = await getCatalogue().catch(() => []);
  return [
    { url: `${base}/`, changeFrequency: "daily" },
    { url: `${base}/shop`, changeFrequency: "daily" },
    ...categories.map((k) => ({ url: `${base}/shop?cat=${k.slug}`, changeFrequency: "daily" as const })),
    ...products.map((p) => ({ url: `${base}/p/${p.slug}`, changeFrequency: "daily" as const })),
    { url: `${base}/about` },
    { url: `${base}/contact` },
    ...Object.keys(policies).map((k) => ({ url: `${base}/policies/${k}` })),
  ];
}
