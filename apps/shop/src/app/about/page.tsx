import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { BhiniLogo } from "@bhini/ui/brand";

import { about } from "../../../content/shop.config";
import { Header, Page } from "@/components/chrome";
import { c } from "@/lib/c";

export const metadata: Metadata = { title: "Our Story", description: "How Bhini Naturals began, how the products are made, and the founder." };

/**
 * TASK-21 B1 (C1, D87): one "Our Story" page. The brand story, then "Meet the founder" at /about#founder.
 * Every word comes from config (`about.story`, `about.founder`); placeholders until Amrita sends them.
 */
export default function OurStoryPage() {
  const f = about.founder;
  const card = { background: c.white, border: `1px solid ${c.line}`, borderRadius: 22, padding: "20px 22px" } as const;
  return (
    <Page header={<Header active="about" />} tab="about">
      <section className="bx-leafpat" style={{ backgroundColor: c.leaf7, color: c.white }}>
        <div className="bx-wrap bx-section" style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 860 }}>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: c.leaf2 }}>Bhini Naturals</span>
          <h1 className="bx-display bx-h1" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.035em" }}>{about.title}</h1>
          <p style={{ margin: 0, fontSize: 18, lineHeight: 1.6, color: c.white }}>{about.intro}</p>
          <a href="#founder" style={{ alignSelf: "flex-start", color: c.white, fontWeight: 700, fontSize: 15, minHeight: 44, display: "inline-flex", alignItems: "center" }}>Meet the founder ↓</a>
        </div>
      </section>

      <div className="bx-wrap" style={{ maxWidth: 860, paddingTop: 36, display: "flex", flexDirection: "column", gap: 16 }}>
        {about.story.map((s) => (
          <section key={s.heading} aria-labelledby={`h-${s.heading}`} style={card}>
            <h2 id={`h-${s.heading}`} className="bx-display" style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>{s.heading}</h2>
            {s.body.map((t) => <p key={t} style={{ margin: "8px 0", fontSize: 16, lineHeight: 1.65 }}>{t}</p>)}
          </section>
        ))}
      </div>

      <section id="founder" aria-labelledby="founder-h" data-testid="founder" style={{ scrollMarginTop: 90 }}>
        <div className="bx-wrap bx-section" style={{ maxWidth: 860 }}>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: c.leaf7 }}>Meet the founder</span>
          <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: 24, alignItems: "start" }}>
            {f.photo ? (
              <Image src={f.photo} alt={`Portrait of ${f.name}`} width={480} height={560} style={{ width: "100%", height: "auto", borderRadius: 24, border: `1px solid ${c.line}` }} />
            ) : (
              <div data-testid="founder-photo" role="img" aria-label="Photo of the founder, coming soon" className="bx-leafpat" style={{ aspectRatio: "6 / 7", borderRadius: 24, backgroundColor: c.leaf2, border: `1px solid ${c.line}`, display: "grid", placeItems: "center", color: c.leaf7 }}>
                <BhiniLogo variant="mark" height={96} decorative />
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <h2 id="founder-h" className="bx-display bx-h2" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.03em" }}>{f.name}</h2>
              <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: c.leaf7 }}>{f.role}</p>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.7 }}>{f.bio}</p>
              <blockquote style={{ margin: "8px 0 0", padding: "14px 18px", borderLeft: `4px solid ${c.sand}`, background: c.sand1, borderRadius: "0 16px 16px 0", fontSize: 18, lineHeight: 1.5, fontWeight: 600 }}>“{f.quote}”</blockquote>
            </div>
          </div>
          <p style={{ margin: "28px 0 0", fontSize: 15 }}><Link href="/shop" style={{ fontWeight: 700 }}>Shop the range →</Link></p>
        </div>
      </section>
    </Page>
  );
}
