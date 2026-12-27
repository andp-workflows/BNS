import { existsSync, readdirSync } from "node:fs";

import type { NextConfig } from "next";

/** TASK-17: the customer website. The browser talks only to this app (the bridge), never to the OPS API. */
const dev = process.env.NODE_ENV !== "production";
/** TASK-25: the staging site (STAGING=1): never indexed; with SHOP_DEMO=1 it shows neutral sample text (content/shop.config.ts). */
const staging = process.env.STAGING === "1";

/** TASK-28: photos dropped into public/products/ are used after the next build (src/lib/photos.ts). */
const photoDir = "public/products";
const photos = existsSync(photoDir) ? readdirSync(photoDir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort().join("|") : "";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  `connect-src 'self'${dev ? " ws: wss:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  transpilePackages: ["@bhini/ui"],
  poweredByHeader: false,
  env: { NEXT_PUBLIC_PRODUCT_PHOTOS: photos, NEXT_PUBLIC_SHOP_SAMPLE: staging && process.env.SHOP_DEMO === "1" ? "1" : "" },
  /** TASK-19: "Returns" became part of "Shipping & Returns"; old links keep working. */
  async redirects() {
    return [{ source: "/policies/returns", destination: "/policies/shipping", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          ...(staging ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
        ],
      },
    ];
  },
};

export default nextConfig;
