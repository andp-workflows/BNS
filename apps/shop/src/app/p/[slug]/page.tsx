import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { accordionFallback, categoryContent } from "../../../../content/shop.config";
import { Header, Page } from "@/components/chrome";
import { ProductView } from "@/components/product-view";
import { Restocking } from "@/components/restocking";
import { RatingLine, ReviewCard } from "@/components/site";
import { c } from "@/lib/c";
import { defaultVariant, related } from "@/lib/catalogue";
import { getCatalogue } from "@/lib/server/app";
import { getReviews } from "@/lib/server/site";
import { OpsError, OpsUnreachable } from "@/lib/server/ops";
import type { ShopItem } from "@/lib/types";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

const load = cache(async (): Promise<ShopItem[] | null> => {
  try {
    return await getCatalogue();
  } catch (e) {
    if (e instanceof OpsUnreachable || e instanceof OpsError) return null;
    throw e;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = (await load())?.find((p) => p.slug === slug);
  if (!item) return { title: "Product" };
  const prices = item.variants.map((v) => v.price);
  return {
    title: item.name,
    description: item.description?.slice(0, 150) ?? `${item.name} (${item.variants.map((v) => v.size).join(", ")}) from ₹${Math.min(...prices)}. Handmade in small batches in Pune, best-before date shown.`,
    alternates: { canonical: `/p/${item.slug}` },
    ...(item.photos[0] ? { openGraph: { title: item.name, images: [{ url: item.photos[0].src, alt: item.photos[0].alt }] } } : {}),
  };
}

/** TASK-23: visible reviews of every size of this product (newest first, six shown), and their average. */
async function productReviews(item: ShopItem) {
  const pages = (await Promise.all(item.variants.map((v) => getReviews(1, v.id)))).filter((p) => p !== null);
  const count = pages.reduce((n, p) => n + p.count, 0);
  if (!count) return null;
  const average = Math.round((pages.reduce((n, p) => n + (p.average ?? 0) * p.count, 0) / count) * 10) / 10;
  const items = pages.flatMap((p) => p.items).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  return (
    <section style={{ paddingBottom: 40 }} aria-labelledby="pdp-reviews" id="reviews" data-testid="pdp-reviews">
      <h2 id="pdp-reviews" className="bx-display" style={{ margin: "0 0 8px", fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em" }}>Reviews</h2>
      <p style={{ margin: "0 0 14px", color: c.ink }}><RatingLine average={average} count={count} /></p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))", gap: 12 }}>
        {items.map((r) => <ReviewCard key={r.id} r={r} showProduct={item.variants.length > 1} />)}
      </div>
    </section>
  );
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const list = await load();
  if (!list) return <Restocking />;
  const item = list.find((p) => p.slug === slug);
  if (!item) notFound();
  const sku = (await searchParams).size;
  const start = item.variants.find((v) => v.sku === sku) ?? defaultVariant(item);
  const extra = categoryContent[item.cat];
  const base = process.env.SHOP_PUBLIC_URL ?? "http://localhost:5100";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: item.name,
    category: item.catLabel,
    ...(item.photos.length ? { image: item.photos.map((x) => `${base}${x.src}`) } : {}),
    ...(item.description ? { description: item.description } : {}),
    brand: { "@type": "Brand", name: "Bhini Naturals" },
    offers: item.variants.map((v) => ({
      "@type": "Offer", sku: v.sku, name: `${item.name} ${v.size}`, priceCurrency: "INR", price: v.price.toFixed(2),
      availability: v.available > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", url: `${base}/p/${item.slug}?size=${encodeURIComponent(v.sku)}`,
    })),
  };
  return (
    <Page header={<Header variant="product" active={item.cat} />} tab="shop" tabletTabs footer={false} bagBar={false}>
      {/* Only text from OPS goes in; "<" is escaped so it cannot close the tag. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <ProductView
        key={item.slug}
        item={item}
        startSku={start.sku}
        related={related(list, item, 10)}
        reviews={await productReviews(item)}
        content={{ about: item.description ?? extra?.about ?? accordionFallback.about, ingredients: item.ingredients ?? accordionFallback.ingredients, howTo: item.howToUse ?? extra?.howTo ?? accordionFallback.howTo, shipping: accordionFallback.shipping }}
      />
    </Page>
  );
}
