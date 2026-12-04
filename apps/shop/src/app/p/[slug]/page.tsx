import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { accordionFallback, categoryContent } from "../../../../content/shop.config";
import { Header, Page } from "@/components/chrome";
import { ProductView } from "@/components/product-view";
import { Restocking } from "@/components/restocking";
import { defaultVariant, related } from "@/lib/catalogue";
import { getCatalogue } from "@/lib/server/app";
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
  };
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
        related={related(list, item)}
        content={{ about: item.description ?? extra?.about ?? accordionFallback.about, ingredients: accordionFallback.ingredients, howTo: extra?.howTo ?? accordionFallback.howTo, shipping: accordionFallback.shipping }}
      />
    </Page>
  );
}
