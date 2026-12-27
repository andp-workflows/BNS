import type { NextConfig } from "next";

/**
 * TASK-13 WP-E (P08): security headers on every route. The API origin comes
 * from NEXT_PUBLIC_API_URL at build time. Development only: Next's dev server
 * needs 'unsafe-eval' (React refresh) and a websocket for hot reload; the
 * production build does not get them.
 */
const apiOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL ?? "").origin;
  } catch {
    return "";
  }
})();
const dev = process.env.NODE_ENV !== "production";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // TASK-23: website pictures are served by the API (/public/media/:id).
  `img-src 'self' data: blob:${apiOrigin ? ` ${apiOrigin}` : ""}`,
  `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ""}${dev ? " ws: wss:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // TASK-15: the shared UI package is TypeScript source, compiled by each app.
  transpilePackages: ["@bhini/ui"],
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
          // TASK-25: the staff system is never indexed by search engines.
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
