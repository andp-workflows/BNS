import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist } from "next/font/google";
import { site } from "../../content/shop.config";
import { c } from "@/lib/c";
import { BagProvider } from "@/components/store";
import "./globals.css";

// Self-hosted at build time (like apps/web), so the CSP stays 'self'. Swap + size-adjust: no layout shift.
const geist = Geist({ variable: "--font-geist", subsets: ["latin"], display: "swap" });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], axes: ["opsz"], display: "swap" });

const url = process.env.SHOP_PUBLIC_URL ?? "http://localhost:5100";

export const metadata: Metadata = {
  metadataBase: new URL(URL.canParse(url) ? url : "http://localhost:5100"),
  title: { default: "Bhini Naturals | Small-batch care, made fresh in Pune", template: "%s | Bhini Naturals" },
  description: site.description,
  applicationName: site.name,
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: site.name, statusBarStyle: "default" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }], apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }] },
  openGraph: { type: "website", siteName: site.name, title: site.name, description: site.description, images: [{ url: "/og.png", width: 1200, height: 630, alt: "Bhini Naturals" }] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // With the keyboard open, the page shrinks so sticky buttons and the field stay visible.
  interactiveWidget: "resizes-content",
  themeColor: c.leaf7,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${geist.variable} ${bricolage.variable}`}>
      <body>
        <BagProvider>{children}</BagProvider>
      </body>
    </html>
  );
}
