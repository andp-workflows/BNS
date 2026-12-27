/**
 * TASK-23: the website content the Owner edits in OPS (Settings → Website), as GET /public/site-content returns it.
 * When OPS cannot be reached, the shop shows `fallbackSite()`, built from content/shop.config.ts (the same
 * defaults OPS was seeded with). Safe in the browser: nothing secret.
 */
import { about, chat, contact, faqs, policies, reviews, SAMPLE, site, social, t } from "../../content/shop.config.ts";

export type BandSpeed = "slow" | "normal" | "fast";
export interface SiteReview { id: string; name: string; stars: number; text: string; date: string; productId: string | null; product: string | null }
export interface SitePolicy { title: string; body: string; updatedOn: string | null }
export type PolicySlug = "shipping" | "refund" | "privacy" | "terms";
export interface SitePicture { id: string; width: number | null; height: number | null }
export interface SitePerson { id: string; name: string; role: string; bio: string; quote: string; photo: SitePicture | null; morePhotos?: string[] }
/** A picture used in a section: a MediaAsset id with its words. */
export interface SectionPicture { id: string; alt: string; caption: string }
export interface SiteHero {
  label: string; headline: string; text: string; button1: string; link1: string; button2: string; link2: string;
  images: SectionPicture[]; productId: string; storyLabel: string; storyTitle: string; storyLink: string; featureTitle: string; featureText: string;
}
export interface SiteCarousel { enabled: boolean; title: string; pick: "auto" | "newest" | "featured"; productIds: string[]; speed: BandSpeed }
export interface SiteContent {
  brand: { displayName: string; tagline: string; email: string; phone: string; whatsapp: string; address: string; mapUrl: string };
  social: { instagram: string; facebook: string; googleReviews: string; youtube: string };
  band: { speed: BandSpeed; messages: string[] };
  story: { title: string; intro: string; story: string; howWeMake: string; storyHeading: string; makeHeading: string; pictures: SectionPicture[] };
  founders: { heading: string; people: SitePerson[] };
  gallery: { onStory: boolean; onHome: boolean; images: (SitePicture & { caption: string; alt: string })[] };
  reviews: { count: number; average: number | null; featured: SiteReview[] };
  faqs: { q: string; a: string }[];
  policies: Record<PolicySlug, SitePolicy>;
  /** TASK-30: the rest of Settings → Website. */
  hero: SiteHero;
  carousel: SiteCarousel;
  headings: { categories: string; freshLabel: string; fresh: string; reviews: string; gallery: string };
  footer: { trust: { title: string; text: string }[]; note: string };
  seo: { title: string; description: string; image: SectionPicture | null };
  /** Photos per OPS product (one size), main photo first. */
  productPhotos: Record<string, { id: string; alt: string }[]>;
  /** True when this is the config copy (OPS did not answer). */
  fallback?: boolean;
}
export interface ReviewPage { count: number; average: number | null; page: number; pageSize: number; items: SiteReview[] }

/** Seconds for one loop of the top band. */
export const BAND_SECONDS: Record<BandSpeed, number> = { slow: 45, normal: 30, fast: 18 };
/** Time between two moves of the products on Home. */
export const CAROUSEL_MS: Record<BandSpeed, number> = { slow: 6500, normal: 4500, fast: 3000 };
/** Under reduced motion the band shows one message at a time, changing every 4 s with a fade (D-number in DECISIONS). */
export const BAND_ROTATE_MS = 4000;

const para = (lines: string[]) => lines.join("\n\n");

export function fallbackSite(): SiteContent {
  return {
    brand: { displayName: site.name, tagline: "Natural care, made by hand in Pune.", email: contact.email, phone: contact.phone, whatsapp: chat.whatsapp, address: contact.address, mapUrl: contact.mapUrl },
    social: { instagram: social.instagram, facebook: social.facebook, googleReviews: reviews.googleUrl, youtube: "" },
    band: { speed: site.bandSpeed, messages: [...site.promo] },
    story: { title: about.title, intro: about.intro, story: para(about.story[0]?.body ?? []), howWeMake: para(about.story[1]?.body ?? []), storyHeading: "How it started", makeHeading: "How we make it", pictures: [] },
    founders: {
      heading: "",
      people: [{ id: "config-founder", name: about.founder.name, role: about.founder.role, bio: about.founder.bio, quote: about.founder.quote, photo: null }],
    },
    gallery: { onStory: true, onHome: false, images: [] },
    reviews: { count: 0, average: null, featured: [] },
    faqs: faqs.map((f) => ({ ...f })),
    policies: Object.fromEntries(
      (["shipping", "refund", "privacy", "terms"] as const).map((k) => [k, { title: policies[k].title, body: para(policies[k].body), updatedOn: null }]),
    ) as Record<PolicySlug, SitePolicy>,
    hero: {
      label: "Fresh batches every week", headline: "Small-batch care,\nmade fresh in Pune.",
      text: "Cold-process soaps, hair oils, henna and lip care. Every pack tells you its batch and best-before date.",
      button1: "Shop now", link1: "/shop", button2: "Our story", link2: "/about", images: [], productId: "",
      storyLabel: "Our story", storyTitle: "Made by hand,\nbatch by batch.", storyLink: "",
      featureTitle: "Best-before on\nevery pack", featureText: "See the batch before you buy.",
    },
    carousel: { enabled: true, title: "Our products", pick: "auto", productIds: [], speed: "normal" },
    headings: { categories: "Shop by category", freshLabel: "Live from our stock", fresh: "Fresh this week", reviews: "What customers say", gallery: "From our workshop" },
    footer: {
      trust: [
        { title: "Small batches, tracked", text: "Made, packed and recorded by batch" },
        { title: "Best-before on every pack", text: "Shown before you buy" },
        { title: "Secure UPI & card payments", text: `Through ${site.gateway}` },
        { title: "Handmade in Pune", text: site.brandStory },
      ],
      note: "",
    },
    seo: { title: "Bhini Naturals | Small-batch care, made fresh in Pune", description: site.description, image: null },
    productPhotos: {},
    fallback: true,
  };
}

/** The staging demo shows neutral sample words for texts the Owner has not filled in yet (TASK-25); other builds are unchanged. */
const sample = <T>(v: T): T => {
  if (typeof v === "string") return t(v.replace("[payment gateway]", site.gateway)) as T;
  if (Array.isArray(v)) return v.map(sample) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sample(x)])) as T;
  return v;
};

/** What OPS sent, over the defaults: an OPS that is one version behind never breaks a page. */
export function completeSite(got: Partial<SiteContent>): SiteContent {
  const base = fallbackSite() as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...base, fallback: undefined };
  for (const [k, v] of Object.entries(got)) {
    const b = base[k];
    out[k] = v && b && typeof v === "object" && typeof b === "object" && !Array.isArray(v) ? { ...b, ...v } : v;
  }
  return (SAMPLE ? sample(out) : out) as unknown as SiteContent;
}

/** "Meet the founder" for one person, "Meet the founders" for more; the Owner's heading wins. */
export const foundersHeading = (f: SiteContent["founders"]) => f.heading.trim() || (f.people.length > 1 ? "Meet the founders" : "Meet the founder");

/** A picture stored in OPS, through the shop (the shop's CSP allows only 'self'). */
export const mediaSrc = (id: string) => `/media/${id}`;

/** "4.6" for 4.6, "5" for 5. */
export const ratingText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
