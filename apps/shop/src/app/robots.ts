import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.SHOP_PUBLIC_URL ?? "http://localhost:5100").replace(/\/+$/, "");
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/checkout", "/order/", "/pay/", "/account"] }, sitemap: `${base}/sitemap.xml` };
}
