import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@bhini/ui";
import AppLayoutWrapper from "@/components/layout/AppLayoutWrapper";

// TASK-15: Geist (text) + Bricolage Grotesque (display), self-hosted at build
// by next/font, so the CSP can stay 'self'.
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["700", "800"],
});

export const metadata: Metadata = {
  title: "Bhini Naturals | Operations",
  description: "Bhini Naturals operations management system",
  applicationName: "Bhini OPS",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Bhini OPS", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#4E5E3E",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geist.variable} ${bricolage.variable}`}>
      <body>
        <ToastProvider>
          <AppLayoutWrapper>{children}</AppLayoutWrapper>
        </ToastProvider>
      </body>
    </html>
  );
}
