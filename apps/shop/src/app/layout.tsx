import type { Metadata, Viewport } from "next";
import { Merriweather_Sans } from "next/font/google";
import { site } from "../../content/shop.config";
import { c } from "@/lib/c";
import { SiteProvider } from "@/components/site";
import { BagProvider } from "@/components/store";
import { getSiteContent } from "@/lib/server/site";
import { mediaSrc } from "@/lib/site";
import "./globals.css";

// Self-hosted at build time (like apps/web), so the CSP stays 'self'. Swap + size-adjust: no layout shift.
// TASK-26: one family for titles and text (Amrita's choice, 25 Dec 2026). Variable file, so 400–800 come from one download.
const merriweather = Merriweather_Sans({ variable: "--font-merriweather", subsets: ["latin"], display: "swap" });

const url = process.env.SHOP_PUBLIC_URL ?? "http://localhost:5100";

/** Title, description and share picture: Settings → Website → Google and sharing. */
export async function generateMetadata(): Promise<Metadata> {
  const { seo, brand } = await getSiteContent();
  const name = brand.displayName || site.name;
  const title = seo.title || name;
  const description = seo.description || site.description;
  return {
  metadataBase: new URL(URL.canParse(url) ? url : "http://localhost:5100"),
  title: { default: title, template: `%s | ${name}` },
  description,
  applicationName: site.name,
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: site.name, statusBarStyle: "default" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }], apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }] },
  openGraph: { type: "website", siteName: name, title, description, images: [seo.image ? { url: mediaSrc(seo.image.id), alt: seo.image.alt } : { url: "/og.png", width: 1200, height: 630, alt: name }] },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // With the keyboard open, the page shrinks so sticky buttons and the field stay visible.
  interactiveWidget: "resizes-content",
  themeColor: c.leaf7,
};

/** TASK-23: every page shows content the Owner edits in OPS (kept 60 s on the server), so pages render per request. */
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const content = await getSiteContent();
  return (
    <html lang="en-IN" className={merriweather.variable}>
      <body>
        {/* The photos of all products stay on the server: each product already carries its own. */}
        <SiteProvider site={{ ...content, productPhotos: {} }}>
          <BagProvider>{children}</BagProvider>
        </SiteProvider>
      </body>
    </html>
  );
}
