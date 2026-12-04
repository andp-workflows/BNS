import Link from "next/link";

import { categories, homeOrder, routines, site } from "../../../content/shop.config";
import { BigArt } from "@/components/art";
import { Header, Page } from "@/components/chrome";
import { Arrow, CalCheck } from "@/components/icons";
import { ProductCard, RecentlyViewed } from "@/components/product-card";
import { Restocking } from "@/components/restocking";
import { c, color } from "@/lib/c";
import { defaultVariant, freshPicks } from "@/lib/catalogue";
import { bestBeforeText, inr } from "@/lib/format";
import { getCatalogue } from "@/lib/server/app";
import { OpsError, OpsUnreachable } from "@/lib/server/ops";

export const dynamic = "force-dynamic";

const eyebrow = { fontSize: 12, fontWeight: 700, color: c.leaf7, letterSpacing: "0.08em", textTransform: "uppercase" as const };
const pill = { height: 52, borderRadius: 999, fontWeight: 700, fontSize: 16, display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;

async function load() {
  try {
    return await getCatalogue();
  } catch (e) {
    if (e instanceof OpsUnreachable || e instanceof OpsError) return null;
    throw e;
  }
}

export default async function Home() {
  const list = await load();
  if (!list) return <Restocking />;
  const featured = list.find((p) => site.featured.test(p.name)) ?? list[0];
  const featuredFresh = featured && bestBeforeText(defaultVariant(featured).bestBefore);
  const byCat = new Map(homeOrder.map((s) => [s, list.filter((p) => p.cat === s).length]));
  const trust = [
    { title: "Small batches, tracked", text: "Made, packed and recorded by batch", bg: c.leaf2, pat: "bx-leafpat" },
    { title: "Best-before on every pack", text: "Shown before you buy", bg: c.sand1, pat: "bx-grain" },
    { title: "Secure UPI & card payments", text: `Through ${site.gateway}`, bg: c.leaf1, pat: "bx-tri" },
    { title: "Handmade in Pune", text: site.brandStory, bg: c.sand2, pat: "bx-leafpat" },
  ];

  return (
    <Page promo header={<Header active="home" />} tab="home">
      <section className="bx-wrap" style={{ paddingTop: 20, paddingBottom: 8 }} aria-label="Welcome">
        <div className="bx-bento">
          <div className="bx-bento-main bx-dark" style={{ position: "relative", borderRadius: 28, background: c.leaf7, overflow: "hidden", padding: 32, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 18 }}>
            <div className="bx-leafpat" style={{ position: "absolute", inset: 0, opacity: 0.9, filter: "brightness(2.2)" }} />
            <span style={{ position: "relative", alignSelf: "flex-start", background: c.leaf2, color: c.leaf7, fontSize: 12, fontWeight: 700, padding: "7px 12px", borderRadius: 999, letterSpacing: "0.06em", textTransform: "uppercase" }}>Fresh batches every week</span>
            <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 14 }}>
              <h1 className="bx-display bx-h1" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.035em", color: c.white }}>Small-batch care,<br />made fresh in Pune.</h1>
              <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, color: c.leaf1, maxWidth: 460 }}>Cold-process soaps, hair oils, henna and lip care. Every pack tells you its batch and best-before date.</p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Link href="/shop" style={{ ...pill, padding: "0 24px", background: c.sand, color: c.ink, gap: 8 }}>Shop now <Arrow /></Link>
                <Link href="/about" style={{ ...pill, padding: "0 20px", border: `1.5px solid ${c.leaf2}`, color: c.white }}>Our story</Link>
              </div>
            </div>
          </div>
          {featured && (
            <Link href={`/p/${featured.slug}`} data-testid="featured" className="bx-grain bx-tile" style={{ borderRadius: 28, backgroundColor: c.sand2, position: "relative", overflow: "hidden", display: "grid", placeItems: "center", textDecoration: "none", color: c.ink }}>
              {featured.kind ? <BigArt kind={featured.kind} name={featured.name} tone={c.leaf} height={160} /> : <span aria-hidden="true" className="bx-display" style={{ fontSize: 90, fontWeight: 800, color: c.sand7 }}>{featured.name.charAt(0)}</span>}
              <span style={{ position: "absolute", left: 12, right: 12, bottom: 12, background: c.white, borderRadius: 14, padding: "9px 12px", fontSize: 12, lineHeight: 1.35 }}>
                <b style={{ display: "block", fontSize: 13 }}>{featured.name} · {featured.variants.length > 1 ? "from " : ""}{inr(Math.min(...featured.variants.map((v) => v.price)))}</b>
                {featuredFresh && <span style={{ color: c.leaf7 }}>{featuredFresh}</span>}
              </span>
            </Link>
          )}
          <Link href="/about#founder" data-testid="story-tile" className="bx-tile bx-leafpat" style={{ borderRadius: 28, backgroundColor: c.leaf2, padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between", textDecoration: "none", color: c.ink }}>
            <span style={eyebrow}>Our story</span>
            <span>
              <span className="bx-display" style={{ display: "block", fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.02em", color: c.leaf7 }}>Made by hand,<br />batch by batch.</span>
              <span style={{ display: "inline-block", marginTop: 8, fontSize: 15, fontWeight: 700 }}>Meet the founder →</span>
            </span>
          </Link>
          <div className="bx-bento-wide bx-tri" style={{ borderRadius: 28, backgroundColor: c.white, border: `1px solid ${c.line}`, padding: 22, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            <span style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="bx-display" style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.05 }}>Best-before on<br />every pack</span>
              <span style={{ fontSize: 14, color: c.grey6 }}>See the batch before you buy.</span>
            </span>
            <span style={{ width: 72, height: 72, borderRadius: 22, background: c.sand1, display: "grid", placeItems: "center", flex: "none" }}><CalCheck /></span>
          </div>
        </div>
      </section>

      <section className="bx-wrap bx-section" aria-labelledby="cats">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 12, marginBottom: 16 }}>
          <h2 id="cats" className="bx-display bx-h2" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.03em" }}>Shop by category</h2>
          <Link href="/shop" className="bx-hit" style={{ fontWeight: 700, fontSize: 14, textDecoration: "none", whiteSpace: "nowrap" }}>See all →</Link>
        </div>
        <div className="bx-cats bx-scroll">
          {homeOrder.map((s) => {
            const k = categories.find((x) => x.slug === s)!;
            return (
              <Link key={s} href={`/shop?cat=${s}`} data-testid={`cat-${s}`} className="bx-tile" style={{ textDecoration: "none", color: c.ink, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, textAlign: "center" }}>
                <span className={k.pat} style={{ width: "100%", aspectRatio: "1", maxWidth: 150, borderRadius: 999, backgroundColor: color[k.bg], display: "grid", placeItems: "center", border: `1px solid ${c.line}` }}>
                  <span aria-hidden="true" className="bx-display" style={{ fontSize: 30, fontWeight: 800, color: color[k.fg] }}>{k.initial}</span>
                </span>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{k.name}</span>
                <span className="bx-wide" style={{ fontSize: 12, color: c.grey6 }}>{k.caption(byCat.get(s) ?? 0)}</span>
              </Link>
            );
          })}
        </div>
        <div className="bx-scroll" style={{ display: "flex", gap: 8, marginTop: 18, alignItems: "center", paddingBottom: 4 }}>
          <span style={{ flex: "none", fontSize: 14, fontWeight: 600, color: c.grey6 }}>Shop by routine</span>
          {routines.map((r) => (
            <Link key={r.slug} href={`/shop?routine=${r.slug}`} className="bx-hit" style={{ flex: "none", padding: "9px 15px", borderRadius: 999, background: c.white, border: `1px solid ${c.line}`, textDecoration: "none", color: c.ink, fontSize: 14, fontWeight: 600 }}>{r.label}</Link>
          ))}
        </div>
      </section>

      <section className="bx-wrap" style={{ paddingBottom: 48 }} aria-labelledby="fresh">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
          <div>
            <span style={eyebrow}>Live from our stock</span>
            <h2 id="fresh" className="bx-display bx-h2" style={{ margin: "4px 0 0", fontWeight: 800, letterSpacing: "-0.03em" }}>Fresh this week</h2>
          </div>
          <Link href="/shop" className="bx-hit" style={{ fontWeight: 700, fontSize: 14, textDecoration: "none" }}>View all products →</Link>
        </div>
        <div className="bx-grid">{freshPicks(list, 8).map((p) => <ProductCard key={p.slug} item={p} variant={defaultVariant(p)} look="home" />)}</div>
      </section>

      <RecentlyViewed list={list.map((p) => ({ slug: p.slug, name: p.name, price: defaultVariant(p).price, index: p.index }))} />

      <section className="bx-wrap" style={{ paddingTop: 48, paddingBottom: 48 }} aria-label="Why Bhini">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
          {trust.map((t) => (
            <div key={t.title} style={{ display: "flex", alignItems: "center", gap: 12, background: c.white, border: `1px solid ${c.line}`, borderRadius: 18, padding: "14px 16px" }}>
              <span className={t.pat} style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: t.bg, flex: "none" }} />
              <span style={{ display: "flex", flexDirection: "column", gap: 2 }}><b style={{ fontSize: 14 }}>{t.title}</b><span style={{ fontSize: 12, color: c.grey6 }}>{t.text}</span></span>
            </div>
          ))}
        </div>
      </section>
    </Page>
  );
}
