"use client";

import { useEffect, useState } from "react";
import { Banner, Skeleton } from "@bhini/ui";

import api from "@/lib/api";
import { CarouselCard, FooterCard, HeadingsCard, HeroCard, ProductPhotosCard, SeoCard } from "./home";
import { FaqsCard, FoundersCard, GalleryCard, ReviewsCard } from "./lists";
import { BandCard, BrandCard, PoliciesCard, SocialCard, StoryCard } from "./sections";
import { DirtyGuard, errorText, unwrap, type WebsiteView } from "./shared";

/**
 * TASK-23: Settings → Website (Owner only). Everything the shop shows that is not a product:
 * contact, social links, the top band, the hero, the moving products, product photos, titles on Home, Our Story,
 * founders, gallery, reviews, FAQs, trust boxes and footer, policies, and what Google shows.
 * Each card saves on its own; changes reach the website within a minute (the shop caches 60 s).
 */
const JUMP = [
  ["brand", "Brand"],
  ["social", "Social"],
  ["band", "Top band"],
  ["hero", "Hero"],
  ["carousel", "Moving products"],
  ["photos", "Product photos"],
  ["headings", "Home titles"],
  ["story", "Our Story"],
  ["founders", "Founders"],
  ["gallery", "Gallery"],
  ["reviews", "Reviews"],
  ["faqs", "FAQs"],
  ["footer", "Trust boxes and footer"],
  ["policies", "Policies"],
  ["seo", "Google and sharing"],
] as const;

export default function WebsiteSettings({ onDirtyChange }: { onDirtyChange?: (keys: string[]) => void }) {
  const [view, setView] = useState<WebsiteView | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api
      .get("/website")
      .then((r) => live && setView(unwrap<WebsiteView>(r)))
      .catch((e) => live && setError(errorText(e)));
    return () => {
      live = false;
    };
  }, []);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!view)
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading the website settings">
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  return (
    <DirtyGuard onChange={onDirtyChange}>
      <div className="space-y-5" data-testid="website-settings">
        <Banner tone="info">Changes show on the website within a minute of saving. Empty fields hide that item on the website.</Banner>
        <nav aria-label="Website sections" className="flex flex-wrap gap-2">
          {JUMP.map(([id, label]) => (
            <a key={id} href={`#website-${id}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-paper">
              {label}
            </a>
          ))}
        </nav>
        <BrandCard value={view.brand} />
        <SocialCard value={view.social} />
        <BandCard value={view.band} />
        <HeroCard value={view.hero} max={view.limits.heroImages} maxBytes={view.limits.imageBytes} />
        <CarouselCard value={view.carousel} max={view.limits.carousel} />
        <ProductPhotosCard />
        <HeadingsCard value={view.headings} />
        <StoryCard value={view.story} max={view.limits.storyImages} maxBytes={view.limits.imageBytes} />
        <FoundersCard heading={view.founders.heading} people={view.people} max={view.limits.founders} maxMore={view.limits.personPhotos} maxBytes={view.limits.imageBytes} />
        <GalleryCard settings={view.gallery} pictures={view.pictures} max={view.limits.gallery} maxBytes={view.limits.imageBytes} />
        <ReviewsCard reviews={view.reviews} maxFeatured={view.limits.featured} googleUrl={view.social.googleReviews} />
        <FaqsCard faqs={view.faqs} />
        <FooterCard value={view.footer} />
        <PoliciesCard value={view.policies} />
        <SeoCard value={view.seo} maxBytes={view.limits.imageBytes} />
      </div>
    </DirtyGuard>
  );
}
