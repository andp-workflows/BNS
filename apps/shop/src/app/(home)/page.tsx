/* eslint-disable @next/next/no-img-element -- workshop pictures come from OPS through /media/[id] (cached a year). */
import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";

import { categories, homeOrder, routines, site, testimonials } from "../../../content/shop.config";
import { BigArt } from "@/components/art";
import { ProductCarousel } from "@/components/carousel";
import { Header, Page } from "@/components/chrome";
import { HeroPictures } from "@/components/hero-pictures";
import { Arrow, CalCheck } from "@/components/icons";
import { ProductCard, RecentlyViewed } from "@/components/product-card";
import { Restocking } from "@/components/restocking";
import { OpenReviewsButton, RatingLine, ReviewCard } from "@/components/site";
import { Testimonials } from "@/components/testimonials";
import { c, color } from "@/lib/c";
import { carouselPick, defaultVariant, freshPicks } from "@/lib/catalogue";
import { bestBeforeText, inr } from "@/lib/format";
import { getCatalogue } from "@/lib/server/app";
import { OpsError, OpsUnreachable } from "@/lib/server/ops";
import { getSiteContent } from "@/lib/server/site";
import { CAROUSEL_MS, mediaSrc } from "@/lib/site";

export const dynamic = "force-dynamic";

const eyebrow = { fontSize: 12, fontWeight: 700, color: c.leaf7, letterSpacing: "0.08em", textTransform: "uppercase" as const };
const pill = { height: 52, borderRadius: 999, fontWeight: 700, fontSize: 16, display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;

/** The Owner's line breaks, as typed. */
const Lines = ({ text }: { text: string }) => text.split("\n").map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>);

/** A page of the website, or an outside link in a new tab. */
function HeroButton({ href, children, style }: { href: string; children: React.ReactNode; style: React.CSSProperties }) {
  return href.startsWith("/") ? <Link href={href} style={style}>{children}</Link> : <a href={href} target="_blank" rel="noopener noreferrer" style={style}>{children}</a>;
}

async function load() {
  try {
    return await getCatalogue();
  } catch (e) {
    if (e instanceof OpsUnreachable || e instanceof OpsError) return null;
    throw e;
  }
}

export default async function Home() {
  const [list, content] = await Promise.all([load(), getSiteContent()]);
  if (!list) return <Restocking />;
  const { hero, headings, carousel } = content;
  const many = content.founders.people.length > 1;
  const said = content.reviews;
  const workshop = content.gallery.onHome ? content.gallery.images.slice(0, 8) : [];
  const featured = list.find((p) => p.variants.some((v) => v.id === hero.productId)) ?? list.find((p) => site.featured.test(p.name)) ?? list[0];
  const featuredFresh = featured && bestBeforeText(defaultVariant(featured).bestBefore);
  const byCat = new Map(homeOrder.map((s) => [s, list.filter((p) => p.cat === s).length]));
  const looks = [{ bg: c.leaf2, pat: "bx-leafpat" }, { bg: c.sand1, pat: "bx-grain" }, { bg: c.leaf1, pat: "bx-tri" }, { bg: c.sand2, pat: "bx-leafpat" }];
  const trust = content.footer.trust.map((t, i) => ({ ...t, ...looks[i % 4] })).filter((t) => t.title.trim() || t.text.trim());

  return (
    <Page promo header={<Header active="home" />} tab="home">
      <section className="bx-wrap" style={{ paddingTop: 20, paddingBottom: 8 }} aria-label="Welcome">
        <div className="bx-bento">
          <div className={hero.images.length ? "bx-bento-main bx-dark has-pics" : "bx-bento-main bx-dark"} data-testid="hero" style={{ position: "relative", borderRadius: 28, background: c.leaf7, overflow: "hidden", padding: 32, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 18 }}>
            <div className="bx-leafpat" style={{ position: "absolute", inset: 0, opacity: 0.9, filter: "brightness(2.2)" }} />
            {hero.images.length > 0 && <HeroPictures images={hero.images} />}
            {hero.label.trim() && <span data-testid="hero-label" style={{ position: "relative", alignSelf: "flex-start", background: c.leaf2, color: c.leaf7, fontSize: 12, fontWeight: 700, padding: "7px 12px", borderRadius: 999, letterSpacing: "0.06em", textTransform: "uppercase" }}>{hero.label}</span>}
            <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 14 }}>
              <h1 className="bx-display bx-h1" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.035em", color: c.white }}><Lines text={hero.headline} /></h1>
              {hero.text.trim() && <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, color: c.leaf1, maxWidth: 460 }}>{hero.text}</p>}
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {hero.button1.trim() && <HeroButton href={hero.link1} style={{ ...pill, padding: "0 24px", background: c.sand, color: c.ink, gap: 8 }}>{hero.button1} <Arrow /></HeroButton>}
                {hero.button2.trim() && <HeroButton href={hero.link2} style={{ ...pill, padding: "0 20px", border: `1.5px solid ${c.leaf2}`, color: c.white }}>{hero.button2}</HeroButton>}
              </div>
            </div>
          </div>
          {featured && (
            <Link href={`/p/${featured.slug}`} data-testid="featured" className="bx-grain bx-tile" style={{ borderRadius: 28, backgroundColor: c.sand2, position: "relative", overflow: "hidden", display: "grid", placeItems: "center", textDecoration: "none", color: c.ink }}>
              {featured.photos[0] ? <Image src={featured.photos[0].src} alt="" fill sizes="(max-width: 1024px) 50vw, 340px" className="bx-photo" /> : featured.kind ? <BigArt kind={featured.kind} name={featured.name} tone={c.leaf} height={160} /> : <span aria-hidden="true" className="bx-display" style={{ fontSize: 90, fontWeight: 800, color: c.sand7 }}>{featured.name.charAt(0)}</span>}
              <span style={{ position: "absolute", left: 12, right: 12, bottom: 12, background: c.white, borderRadius: 14, padding: "9px 12px", fontSize: 12, lineHeight: 1.35 }}>
                <b style={{ display: "block", fontSize: 13 }}>{featured.name} · {featured.variants.length > 1 ? "from " : ""}{inr(Math.min(...featured.variants.map((v) => v.price)))}</b>
                {featuredFresh && <span style={{ color: c.leaf7 }}>{featuredFresh.replace(/[\d-]+$/, "")}<span style={{ whiteSpace: "nowrap" }}>{/[\d-]*$/.exec(featuredFresh)![0]}</span></span>}
              </span>
            </Link>
          )}
          <Link href={many ? "/about#founders" : "/about#founder"} data-testid="story-tile" className="bx-tile bx-leafpat" style={{ borderRadius: 28, backgroundColor: c.leaf2, padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between", textDecoration: "none", color: c.ink }}>
            <span style={eyebrow}>{hero.storyLabel}</span>
            <span>
              <span className="bx-display" style={{ display: "block", fontSize: 30, fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.02em", color: c.leaf7 }}><Lines text={hero.storyTitle} /></span>
              <span style={{ display: "inline-block", marginTop: 8, fontSize: 15, fontWeight: 700 }}>{hero.storyLink.trim() ? `${hero.storyLink.trim()} →` : content.founders.people.length ? (many ? "Meet the founders →" : "Meet the founder →") : "Read our story →"}</span>
            </span>
          </Link>
          <div className="bx-bento-wide bx-tri" style={{ borderRadius: 28, backgroundColor: c.white, border: `1px solid ${c.line}`, padding: 22, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
            <span style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="bx-display" style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.05 }}><Lines text={hero.featureTitle} /></span>
              <span style={{ fontSize: 14, color: c.grey6 }}>{hero.featureText}</span>
            </span>
            <span style={{ width: 72, height: 72, borderRadius: 22, background: c.sand1, display: "grid", placeItems: "center", flex: "none" }}><CalCheck /></span>
          </div>
        </div>
      </section>

      {carousel.enabled && <div className="bx-wrap" style={{ paddingTop: 28 }}>
        <ProductCarousel id="our-products" title={carousel.title} everyMs={CAROUSEL_MS[carousel.speed]} items={carouselPick(list, carousel.pick, carousel.productIds)} more={<Link href="/shop" className="bx-hit" style={{ fontWeight: 700, fontSize: 14, textDecoration: "none", whiteSpace: "nowrap" }}>See all →</Link>} />
      </div>}

      <section className="bx-wrap bx-section" aria-labelledby="cats">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 12, marginBottom: 16 }}>
          <h2 id="cats" className="bx-display bx-h2" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.03em" }}>{headings.categories}</h2>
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
            {headings.freshLabel.trim() && <span style={eyebrow}>{headings.freshLabel}</span>}
            <h2 id="fresh" className="bx-display bx-h2" style={{ margin: "4px 0 0", fontWeight: 800, letterSpacing: "-0.03em" }}>{headings.fresh}</h2>
          </div>
          <Link href="/shop" className="bx-hit" style={{ fontWeight: 700, fontSize: 14, textDecoration: "none" }}>View all products →</Link>
        </div>
        <div className="bx-grid">{freshPicks(list, 8).map((p) => <ProductCard key={p.slug} item={p} variant={defaultVariant(p)} look="home" />)}</div>
      </section>

      {said.featured.length > 0 ? (
        <section className="bx-wrap" style={{ paddingBottom: 48 }} aria-labelledby="said" data-testid="home-reviews">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
            <div>
              <span style={eyebrow}>Reviews</span>
              <h2 id="said" className="bx-display bx-h2" style={{ margin: "4px 0 8px", fontWeight: 800, letterSpacing: "-0.03em" }}>{headings.reviews}</h2>
              <RatingLine average={said.average} count={said.count} />
            </div>
            <OpenReviewsButton testId="home-all-reviews">Read all reviews</OpenReviewsButton>
          </div>
          <div className="bx-strip" tabIndex={0} aria-label="Featured reviews">
            {said.featured.map((r) => <ReviewCard key={r.id} r={r} />)}
          </div>
        </section>
      ) : (
        // Until the Owner has featured a review: the placeholder words of TASK-28 (D131).
        <section className="bx-wrap" style={{ paddingBottom: 48 }} aria-labelledby="said" data-testid="home-reviews">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
            <h2 id="said" className="bx-display bx-h2" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.03em" }}>{headings.reviews}</h2>
            <Link href="/policies/testimonials" className="bx-hit" style={{ fontWeight: 700, fontSize: 14, textDecoration: "none" }}>All reviews →</Link>
          </div>
          <Testimonials list={testimonials.slice(0, 3)} />
        </section>
      )}

      <RecentlyViewed list={list.map((p) => ({ slug: p.slug, name: p.name, price: defaultVariant(p).price, index: p.index, photo: p.photos[0]?.src }))} />

      {workshop.length > 0 && (
        <section className="bx-wrap" style={{ paddingTop: 48 }} aria-labelledby="workshop" data-testid="home-workshop">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
            <h2 id="workshop" className="bx-display bx-h2" style={{ margin: 0, fontWeight: 800, letterSpacing: "-0.03em" }}>{headings.gallery}</h2>
            <Link href="/about#gallery" className="bx-hit" style={{ fontWeight: 700, fontSize: 14, textDecoration: "none" }}>See the gallery →</Link>
          </div>
          <div className="bx-strip" tabIndex={0} aria-label="Pictures from our workshop">
            {workshop.map((g) => (
              <figure key={g.id} style={{ margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                <img src={mediaSrc(g.id)} alt={g.alt} width={g.width ?? 800} height={g.height ?? 600} loading="lazy" decoding="async" style={{ width: "100%", height: "auto", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: 18, border: `1px solid ${c.line}`, background: c.sand1 }} />
                {g.caption && <figcaption style={{ fontSize: 13, color: c.grey7 }}>{g.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}

      {trust.length > 0 && <section className="bx-wrap" style={{ paddingTop: 48, paddingBottom: 48 }} aria-label="Why Bhini">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
          {trust.map((t, i) => (
            <div key={i} data-testid="trust-box" style={{ display: "flex", alignItems: "center", gap: 12, background: c.white, border: `1px solid ${c.line}`, borderRadius: 18, padding: "14px 16px" }}>
              <span className={t.pat} style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: t.bg, flex: "none" }} />
              <span style={{ display: "flex", flexDirection: "column", gap: 2 }}><b style={{ fontSize: 14 }}>{t.title}</b><span style={{ fontSize: 12, color: c.grey6 }}>{t.text}</span></span>
            </div>
          ))}
        </div>
      </section>}
    </Page>
  );
}
