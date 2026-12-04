import type { Metadata } from "next";

import { categories } from "../../../content/shop.config";
import { Header, Page } from "@/components/chrome";
import { Restocking } from "@/components/restocking";
import { ShopView } from "@/components/shop-view";
import { readFilters } from "@/lib/catalogue";
import { getCatalogue } from "@/lib/server/app";
import { OpsError, OpsUnreachable } from "@/lib/server/ops";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const f = readFilters(await searchParams);
  const cat = categories.find((k) => k.slug === f.cat)?.chip;
  return {
    title: cat ?? "Shop all products",
    description: `${cat ?? "All products"} from Bhini Naturals: live stock, prices and best-before dates.`,
    alternates: { canonical: cat ? `/shop?cat=${f.cat}` : "/shop" },
  };
}

async function load() {
  try {
    return await getCatalogue();
  } catch (e) {
    if (e instanceof OpsUnreachable || e instanceof OpsError) return null;
    throw e;
  }
}

export default async function ShopPage({ searchParams }: Props) {
  const list = await load();
  if (!list) return <Restocking />;
  const filters = readFilters(await searchParams);
  return (
    <Page header={<Header variant="shop" q={filters.q} />} tab="shop" footer={false} bagNote={false}>
      <ShopView list={list} initial={filters} />
    </Page>
  );
}
