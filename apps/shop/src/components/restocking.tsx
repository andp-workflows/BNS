import Link from "next/link";

import { c } from "@/lib/c";
import { Header, Page } from "./chrome";
import { BhiniLogo } from "@bhini/ui/brand";

/** Shown when OPS cannot be reached. Never a raw error. */
export function Restocking({ title = "We're restocking the shelves, try again in a minute." }: { title?: string }) {
  return (
    <Page header={<Header variant="home" />} tab="home" bagBar={false}>
      <div className="bx-wrap" data-testid="restocking" style={{ padding: "72px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 16, textAlign: "center" }}>
        <span className="bx-leafpat" style={{ width: 104, height: 104, borderRadius: 999, backgroundColor: c.leaf2, display: "grid", placeItems: "center" }}><span style={{ color: c.ink }}><BhiniLogo variant="mark" height={56} decorative /></span></span>
        <h1 className="bx-display" style={{ margin: 0, fontSize: 32, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1, maxWidth: 520 }}>{title}</h1>
        <p style={{ margin: 0, color: c.grey6, fontSize: 15 }}>Your bag is safe on this device.</p>
        {/* A full load, so the page asks OPS again. */}
        <a href="" style={{ height: 52, padding: "0 24px", borderRadius: 999, background: c.sand, color: c.ink, fontWeight: 700, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Try again</a>
        <Link href="/" style={{ fontWeight: 700, fontSize: 14, minHeight: 44, display: "inline-flex", alignItems: "center" }}>Home</Link>
      </div>
    </Page>
  );
}
