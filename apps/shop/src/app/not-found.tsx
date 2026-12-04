import type { Metadata } from "next";
import Link from "next/link";

import { Header, Page } from "@/components/chrome";
import { c } from "@/lib/c";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <Page header={<Header variant="home" />} tab="home">
      <div className="bx-wrap" style={{ padding: "72px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 16, textAlign: "center" }}>
        <h1 className="bx-display" style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.03em" }}>We couldn&apos;t find that page</h1>
        <p style={{ margin: 0, color: c.grey6, fontSize: 15 }}>The product may have left the shop.</p>
        <Link href="/shop" style={{ height: 52, padding: "0 24px", borderRadius: 999, background: c.sand, color: c.ink, fontWeight: 700, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Shop all products</Link>
      </div>
    </Page>
  );
}
