/* eslint-disable @next/next/no-img-element -- pictures come from OPS through /media/[id] (cached a year); sizes are known. */
import type { Metadata } from "next";
import Link from "next/link";

import { BhiniLogo } from "@bhini/ui/brand";
import { SimpleText } from "@bhini/ui/simple-text";

import { Header, Page } from "@/components/chrome";
import { c } from "@/lib/c";
import { getSiteContent } from "@/lib/server/site";
import { foundersHeading, mediaSrc, type SitePerson } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSiteContent();
  const many = s.founders.people.length > 1;
  return { title: s.story.title || "Our Story", description: `How ${s.brand.displayName || "Bhini Naturals"} began, how the products are made, and the ${many ? "founders" : "founder"}.` };
}

const card = { background: c.white, border: `1px solid ${c.line}`, borderRadius: 22, padding: "20px 22px" } as const;
const eyebrow = { fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: c.leaf7 } as const;
const linkStyle = { color: c.leaf7, fontWeight: 600 };

function Person({ p, one }: { p: SitePerson; one: boolean }) {
  return (
    <article data-testid="founder-card" aria-labelledby={`p-${p.id}`} style={{ display: "grid", gap: 18, gridTemplateColumns: one ? "repeat(auto-fit, minmax(min(240px, 100%), 1fr))" : "1fr", alignItems: "start" }}>
      {p.photo ? (
        <img src={mediaSrc(p.photo.id)} alt={`Portrait of ${p.name}`} width={p.photo.width ?? 480} height={p.photo.height ?? 560} loading="lazy" decoding="async"
          style={{ width: "100%", height: "auto", aspectRatio: "6 / 7", objectFit: "cover", borderRadius: 24, border: `1px solid ${c.line}`, background: c.sand1 }} />
      ) : (
        <div data-testid="founder-photo" role="img" aria-label={`Photo of ${p.name}, coming soon`} className="bx-leafpat" style={{ aspectRatio: "6 / 7", borderRadius: 24, backgroundColor: c.leaf2, border: `1px solid ${c.line}`, display: "grid", placeItems: "center", color: c.leaf7 }}>
          <BhiniLogo variant="mark" height={96} decorative />
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h3 id={`p-${p.id}`} className="bx-display" style={{ margin: 0, fontSize: one ? 34 : 26, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1 }}>{p.name}</h3>
        {p.role && <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: c.leaf7 }}>{p.role}</p>}
        <SimpleText text={p.bio} paragraphStyle={{ margin: "0 0 10px", fontSize: 16, lineHeight: 1.7 }} linkStyle={linkStyle} />
        {p.quote && <blockquote style={{ margin: "8px 0 0", padding: "14px 18px", borderLeft: `4px solid ${c.sand}`, background: c.sand1, borderRadius: "0 16px 16px 0", fontSize: 18, lineHeight: 1.5, fontWeight: 600 }}>“{p.quote}”</blockquote>}
        {(p.morePhotos?.length ?? 0) > 0 && (
          <div data-testid="founder-more" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginTop: 6 }}>
            {p.morePhotos!.map((id, i) => <img key={id} src={mediaSrc(id)} alt={`${p.name}, picture ${i + 2}`} width={300} height={300} loading="lazy" decoding="async" style={{ width: "100%", height: "auto", aspectRatio: "1", objectFit: "cover", borderRadius: 14, border: `1px solid ${c.line}` }} />)}
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * TASK-23 (from TASK-21 B1, D87): Our Story = the story, then the founders (1 to 6, side by side on wide
 * screens, stacked on phones; /about#founder and /about#founders), then the gallery. Everything from OPS.
 */
export default async function OurStoryPage() {
  const s = await getSiteContent();
  const people = s.founders.people;
  const one = people.length === 1;
  const heading = foundersHeading(s.founders);
  const pictures = s.gallery.onStory ? s.gallery.images : [];
  const sections = [
    { id: "story-text", title: s.story.storyHeading || "How it started", text: s.story.story },
    { id: "story-make", title: s.story.makeHeading || "How we make it", text: s.story.howWeMake },
  ].filter((x) => x.text.trim());
  return (
    <Page header={<Header active="about" />} tab="about">
      <section className="bx-leafpat" style={{ backgroundColor: c.leaf7, color: c.white }}>
        <div className="bx-wrap bx-section" style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 860 }}>
          <span style={{ ...eyebrow, color: c.leaf2 }}>{s.brand.displayName || "Bhini Naturals"}</span>
          <h1 className="bx-display bx-h1" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.035em" }}>{s.story.title || "Our Story"}</h1>
          {s.story.intro && <p style={{ margin: 0, fontSize: 18, lineHeight: 1.6, color: c.white }}>{s.story.intro}</p>}
          {people.length > 0 && <a href={one ? "#founder" : "#founders"} style={{ alignSelf: "flex-start", color: c.white, fontWeight: 700, fontSize: 15, minHeight: 44, display: "inline-flex", alignItems: "center" }}>{heading} ↓</a>}
        </div>
      </section>

      {sections.length > 0 && (
        <div className="bx-wrap" style={{ maxWidth: 860, paddingTop: 36, display: "flex", flexDirection: "column", gap: 16 }}>
          {sections.map((x) => (
            <section key={x.id} aria-labelledby={`h-${x.id}`} style={card} data-testid={x.id}>
              <h2 id={`h-${x.id}`} className="bx-display" style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>{x.title}</h2>
              <SimpleText text={x.text} paragraphStyle={{ margin: "8px 0", fontSize: 16, lineHeight: 1.65 }} linkStyle={linkStyle} />
            </section>
          ))}
        </div>
      )}

      {s.story.pictures.length > 0 && (
        <div className="bx-wrap" data-testid="story-pictures" style={{ maxWidth: 860, paddingTop: 16, display: "grid", gridTemplateColumns: s.story.pictures.length > 1 ? "repeat(auto-fit, minmax(min(260px, 100%), 1fr))" : "1fr", gap: 14 }}>
          {s.story.pictures.map((g) => (
            <figure key={g.id} style={{ margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              <img src={mediaSrc(g.id)} alt={g.alt} width={800} height={600} loading="lazy" decoding="async" style={{ width: "100%", height: "auto", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: 22, border: `1px solid ${c.line}`, background: c.sand1 }} />
              {g.caption && <figcaption style={{ fontSize: 13, color: c.grey7 }}>{g.caption}</figcaption>}
            </figure>
          ))}
        </div>
      )}

      {people.length > 0 && (
        <section id="founders" aria-labelledby="founder-h" data-testid="founder" data-count={people.length} style={{ scrollMarginTop: 90 }}>
          <span id="founder" style={{ display: "block", scrollMarginTop: 90 }} />
          <div className="bx-wrap bx-section" style={{ maxWidth: one ? 860 : 1100 }}>
            <h2 id="founder-h" className="bx-display bx-h2" style={{ margin: "0 0 18px", fontWeight: 800, letterSpacing: "-0.03em" }}>{heading}</h2>
            <div className={one ? "bx-founders is-one" : "bx-founders"} data-testid="founders">
              {people.map((p) => <Person key={p.id} p={p} one={one} />)}
            </div>
            <p style={{ margin: "28px 0 0", fontSize: 15 }}><Link href="/shop" style={{ fontWeight: 700 }}>Shop the range →</Link></p>
          </div>
        </section>
      )}

      {pictures.length > 0 && (
        <section id="gallery" aria-labelledby="gallery-h" data-testid="gallery" style={{ scrollMarginTop: 90 }}>
          <div className="bx-wrap" style={{ maxWidth: 1100, paddingBottom: 56 }}>
            <span style={eyebrow}>Gallery</span>
            <h2 id="gallery-h" className="bx-display bx-h2" style={{ margin: "4px 0 18px", fontWeight: 800, letterSpacing: "-0.03em" }}>{s.headings.gallery}</h2>
            <div className="bx-gallery">
              {pictures.map((g) => (
                <figure key={g.id} style={{ margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                  <img src={mediaSrc(g.id)} alt={g.alt} width={g.width ?? 800} height={g.height ?? 600} loading="lazy" decoding="async" />
                  {g.caption && <figcaption style={{ fontSize: 13, color: c.grey7 }}>{g.caption}</figcaption>}
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}
    </Page>
  );
}
