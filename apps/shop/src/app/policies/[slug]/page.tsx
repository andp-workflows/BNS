import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { faqs, policies, reviews, testimonials } from "../../../../content/shop.config";
import { Header, Page } from "@/components/chrome";
import { c } from "@/lib/c";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(policies).map((slug) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = policies[(await params).slug];
  return { title: p?.title ?? "Policy", description: `${p?.title ?? "Policy"} of Bhini Naturals.` };
}

const box = { background: c.white, border: `1px solid ${c.line}`, borderRadius: 20, padding: "8px 20px" } as const;

/** Policies, FAQs (accordion) and testimonials (TASK-19 B4). All text comes from config. */
export default async function PolicyPage({ params }: Props) {
  const slug = (await params).slug;
  const p = policies[slug];
  if (!p) notFound();
  return (
    <Page header={<Header />} tab="none">
      <article className="bx-wrap" style={{ maxWidth: 760, paddingTop: 28, paddingBottom: 64 }}>
        <h1 className="bx-display bx-h2" style={{ margin: "0 0 16px", fontWeight: 800, letterSpacing: "-0.03em" }}>{p.title}</h1>
        {slug === "faqs" && (
          <div data-testid="faqs" style={{ ...box, padding: "4px 20px" }}>
            {faqs.map((f, i) => (
              <details key={f.q} style={{ borderTop: i ? `1px solid ${c.line}` : "none" }}>
                <summary style={{ fontWeight: 700, fontSize: 16, cursor: "pointer" }}>{f.q}</summary>
                <p style={{ margin: "0 0 14px", fontSize: 15, lineHeight: 1.65 }}>{f.a}</p>
              </details>
            ))}
          </div>
        )}
        {slug === "testimonials" && (
          <>
            <div data-testid="testimonials" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: 14 }}>
              {testimonials.map((t, i) => (
                <figure key={t.name} className={["bx-leafpat", "bx-grain", "bx-tri"][i % 3]} style={{ margin: 0, borderRadius: 22, padding: 20, backgroundColor: [c.leaf1, c.sand1, c.paper][i % 3], border: `1px solid ${c.line}`, display: "flex", flexDirection: "column", gap: 12 }}>
                  <blockquote style={{ margin: 0, fontSize: 17, lineHeight: 1.55, fontWeight: 600 }}>“{t.quote}”</blockquote>
                  <figcaption style={{ fontSize: 13, color: c.grey7 }}>{t.name}</figcaption>
                </figure>
              ))}
            </div>
            <p style={{ margin: "14px 0 0", fontSize: 14, color: c.grey6 }}>Placeholders until Bhini sends real customer words.</p>
            {reviews.googleUrl && <p style={{ margin: "14px 0 0" }}><a href={reviews.googleUrl} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700 }}>Review us on Google ↗</a></p>}
          </>
        )}
        {p.body.length > 0 && <div style={box}>{p.body.map((t) => <p key={t} style={{ fontSize: 15, lineHeight: 1.65, margin: "12px 0" }}>{t}</p>)}</div>}
      </article>
    </Page>
  );
}
