/**
 * TASK-17: everything the shop shows that OPS does not store (D69).
 * Products, prices, stock, best-before dates and orders are NEVER here: they come from OPS.
 * `[From Bhini: …]` marks real content still to come. Safe to import in the browser (no secrets).
 */
/**
 * TASK-25: the staging site (STAGING=1 with SHOP_DEMO=1, set at build; see next.config.ts) shows neutral sample
 * text instead of `[From Bhini: …]`, so the client sees a clean demo. Never invented facts; every other build is unchanged.
 */
export const SAMPLE = process.env.NEXT_PUBLIC_SHOP_SAMPLE === "1";
export function t(text: string, sample?: string): string {
  if (!SAMPLE) return text;
  return sample ?? text.replace(/\[From Bhini: ([^\]]+)\]/g, (_, what: string) => `Sample text (Bhini will add: ${what.replace(/, .*$/, "")}).`);
}

export type Kind = "soap" | "bottle" | "jar" | "stick" | "brush";
export type Pattern = "bx-leafpat" | "bx-grain" | "bx-tri";

export interface CategoryDef {
  slug: string;
  /** Name on the home page tile. */
  name: string;
  /** Name on the shop chips and filters. */
  chip: string;
  initial: string;
  bg: "leaf-100" | "sand-100" | "leaf-200" | "sand-200";
  fg: "leaf-700" | "sand-700";
  pat: Pattern;
  /** Caption under the home tile; `n` is the live number of products. */
  caption: (n: number) => string;
  /** Matches an OPS product by its category and name. First match wins, in the order below. */
  match: (opsCategory: string, name: string) => boolean;
  kind: (name: string) => Kind | null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Order matters for matching (lips before face & body, dye before hair). */
export const categories: CategoryDef[] = [
  {
    slug: "soaps", name: "Soaps", chip: "Soaps", initial: "S", bg: "leaf-100", fg: "leaf-700", pat: "bx-leafpat",
    caption: (n) => plural(n, "bar"),
    match: (c) => /soap/i.test(c),
    kind: () => "soap",
  },
  {
    slug: "lips", name: "Lipsticks", chip: "Lips", initial: "L", bg: "sand-100", fg: "sand-700", pat: "bx-tri",
    caption: (n) => plural(n, "shade"),
    match: (c, name) => /lip/i.test(c) || /^lip/i.test(name),
    kind: () => "stick",
  },
  {
    slug: "face-body", name: "Face & Body", chip: "Face & Body", initial: "F", bg: "sand-100", fg: "sand-700", pat: "bx-grain",
    caption: () => "Lotions & balms",
    match: (c) => /face|body/i.test(c),
    kind: (name) => (/oil|water/i.test(name) ? "bottle" : "jar"),
  },
  {
    slug: "hair-dye", name: "Hair Dye", chip: "Hair Dye", initial: "D", bg: "sand-200", fg: "sand-700", pat: "bx-leafpat",
    caption: () => "Henna & indigo",
    match: (c) => /dye/i.test(c),
    kind: () => "jar",
  },
  {
    slug: "hair-care", name: "Hair Care", chip: "Hair Care", initial: "H", bg: "leaf-200", fg: "leaf-700", pat: "bx-tri",
    caption: () => "Oils & packs",
    match: (c) => /hair/i.test(c),
    kind: (name) => (/oil/i.test(name) ? "bottle" : /bar/i.test(name) ? "soap" : "jar"),
  },
  {
    slug: "bamboo", name: "Bamboo", chip: "Bamboo", initial: "B", bg: "leaf-100", fg: "leaf-700", pat: "bx-grain",
    caption: () => "Brushes & loofah",
    match: (c) => /bamboo/i.test(c),
    kind: (name) => (/brush/i.test(name) ? "brush" : null),
  },
];

/** Display order on the home tiles and on the shop chips. */
export const homeOrder = ["soaps", "face-body", "hair-care", "hair-dye", "lips", "bamboo"];
export const chipOrder = ["soaps", "hair-care", "hair-dye", "lips", "face-body", "bamboo"];

/** "Shop by routine" chips → a set of categories (and, optionally, a name rule). */
export const routines: { slug: string; label: string; cats: string[]; name?: RegExp }[] = [
  { slug: "bath-time", label: "Bath time", cats: ["soaps", "face-body"] },
  { slug: "hair-day", label: "Hair day", cats: ["hair-care"] },
  { slug: "natural-hair-colour", label: "Natural hair colour", cats: ["hair-dye"] },
  { slug: "lips", label: "Lips", cats: ["lips"] },
  { slug: "zero-plastic", label: "Zero-plastic swaps", cats: ["bamboo", "soaps"] },
];

/**
 * TASK-19 (D80): contact details, links and texts Amrita still has to send. Demo values are neutral placeholders:
 * `example` links and a 90000… number. An empty link hides the button that uses it.
 */
export const contact = {
  phone: t("[From Bhini: phone]", "+91 90000 00000"),
  email: t("[From Bhini: email]", "hello@example.com"),
  address: t("[From Bhini: address]", "Pune, Maharashtra (sample)"),
  /** A plain map link (no embedded map). */
  mapUrl: "https://maps.example.com/?q=Bhini+Naturals+Pune",
};
/** TASK-21 B2: the contact dialog rows. A link shows only once the value is real (no mailto:/tel: on a placeholder). */
export function contactRows(c: { phone: string; email: string; address: string; mapUrl: string }) {
  const tel = c.phone.replace(/[^\d+]/g, "");
  return [
    { label: "Email", value: c.email, href: /^[^\s@\[]+@[^\s@]+\.[^\s@]+$/.test(c.email) ? `mailto:${c.email}` : undefined, link: "Write" },
    { label: "Phone", value: c.phone, href: /^\+?\d{8,15}$/.test(tel) ? `tel:${tel}` : undefined, link: "Call" },
    { label: "Address", value: c.address, href: /^https:\/\//.test(c.mapUrl) ? c.mapUrl : undefined, link: "Map" },
  ];
}
export const social = {
  instagram: "https://instagram.com/example",
  facebook: "https://facebook.com/example",
};
/** Chat = a WhatsApp link, no integration (D78). Country code + number, digits only. */
export const chat = { whatsapp: "919000000000" };
/** "Review us" = an external Google review link (D79). Empty hides it. */
export const reviews = { googleUrl: "https://g.page/r/example/review" };

/**
 * "Our Story" (TASK-21, D87): the brand story, then "Meet the founder" (/about#founder).
 * Placeholders only until Amrita sends the text and a photo; never invented. `photo` = a file in public/ (empty: illustration).
 */
export const about = {
  title: "Our Story",
  intro: t("[From Bhini: one line on who we are]"),
  story: [
    { heading: "How it started", body: [t("[From Bhini: brand story]")] },
    { heading: "How we make it", body: ["Small batches, made by hand in Pune. Every pack carries its batch number and best-before date.", t("[From Bhini: how the products are made]")] },
  ],
  founder: {
    name: t("[From Bhini: founder name]", "The founder (sample)"),
    role: t("[From Bhini: founder role]", "Founder"),
    bio: t("[From Bhini: founder bio, 80 to 120 words]"),
    quote: t("[From Bhini: a short quote from the founder]"),
    photo: "",
  },
};

export const faqs: { q: string; a: string }[] = [
  { q: "Where do you deliver?", a: t("Free delivery in Pune (demo rule). [From Bhini: delivery areas and charges]") },
  { q: "How do I track my order?", a: "Use Track my order with your mobile number and order number." },
  { q: "Do I need an account?", a: "No. You check out with your mobile number." },
  { q: t("[From Bhini: question]", "Is this website real?"), a: t("[From Bhini: answer]", "This is a demo with sample products and orders. Payments are a demo: no money moves.") },
];

/** Placeholders until Amrita sends real ones: never invent real-sounding quotes. */
export const testimonials: { quote: string; name: string }[] = [
  { quote: t("[From Bhini: customer quote 1]", "Sample text: a customer review will appear here."), name: t("Placeholder customer A", "Sample") },
  { quote: t("[From Bhini: customer quote 2]", "Sample text: a customer review will appear here."), name: t("Placeholder customer B", "Sample") },
  { quote: t("[From Bhini: customer quote 3]", "Sample text: a customer review will appear here."), name: t("Placeholder customer C", "Sample") },
];

export const site = {
  name: "Bhini Naturals",
  description: "Cold-process soaps, hair oils, henna and lip care, handmade in small batches in Pune.",
  promo: [
    // TASK-25: the staging site says plainly that it is a demo.
    ...(SAMPLE ? ["Demo site: sample products, demo payments (no money moves)"] : []),
    "Handmade in small batches in Pune",
    "Every pack shows its batch and best-before date",
    "Free delivery in Pune (demo rule)",
  ],
  /** The green band under the menu: `promo` above, in this speed. slow 45 s, normal 30 s, fast 18 s for one round. */
  bandSpeed: "normal" as "slow" | "normal" | "fast",
  /** Shown in "Secure payments by …" until Parth picks a gateway (D68). */
  gateway: t("[payment gateway]", "a demo payment page (no money moves)"),
  contact,
  brandStory: t("[Brand story from Amrita]", "Sample text: Bhini will add their story here."),
  /** The product on the home hero tile: the first live product whose name matches. */
  featured: /^hair oil/i,
};

/** Delivery rule (D69). OPS orders have no delivery charge, so the charge must stay 0 (D74). */
export const delivery = {
  label: "Free delivery in Pune (demo rule)",
  /** First three digits of the pincodes we deliver to. */
  prefixes: ["411", "412"],
  charge: 0,
  notServed: "We don't deliver to this pincode yet.",
};

export const accordionFallback = {
  about: t("[From Bhini: product description, what it is and who it is for]"),
  ingredients: t("[From Bhini: ingredients]"),
  howTo: t("[From Bhini: how to use]"),
  shipping: t("Free delivery in Pune (demo rule). [From Bhini: shipping and returns policy]"),
};

/** Optional text per category. The product's own OPS description, when present, is used for "About". */
export const categoryContent: Record<string, { about?: string; howTo?: string }> = {
  soaps: { about: t("A cold-process bar, cut and cured in small batches. [From Bhini: product description]"), howTo: "Lather with water, rinse, and keep the bar dry between uses." },
  "hair-care": { about: t("Small-batch hair care. [From Bhini: product description]"), howTo: t("[From Bhini: how to use]") },
};

/** Text pages under /policies/<slug>. FAQs and testimonials are pages too (from the lists above). */
export const policies: Record<string, { title: string; body: string[] }> = {
  shipping: {
    title: "Shipping & Returns",
    body: [
      "Orders are packed and dispatched after payment.",
      "Free delivery in Pune (demo rule).",
      t("[From Bhini: delivery areas, charges and timelines]"),
      t("[From Bhini: returns policy]"),
    ],
  },
  privacy: {
    title: "Privacy Policy",
    body: [
      "We use your mobile number to find your orders, and your address to deliver them.",
      "Your bag, wishlist and recently viewed products are kept on this device only.",
      t("[From Bhini: privacy policy]"),
    ],
  },
  terms: { title: "Terms & Conditions", body: [t("[From Bhini: terms and conditions]")] },
  refund: { title: "Refund Policy", body: [t("[From Bhini: refund policy]")] },
  faqs: { title: "FAQs", body: [] },
  testimonials: { title: "Testimonials", body: [] },
};

/** Footer quick links, in the order of Amrita's sketch. "Review Us" only when a review link is set. */
export function quickLinksFor(googleUrl: string): { label: string; href: string; external?: boolean }[] {
  return [
    { label: "Shipping & Returns", href: "/policies/shipping" },
    { label: "Privacy Policy", href: "/policies/privacy" },
    { label: "Terms & Conditions", href: "/policies/terms" },
    { label: "Refund Policy", href: "/policies/refund" },
    { label: "Testimonials", href: "/policies/testimonials" },
    ...(googleUrl ? [{ label: "Review Us", href: googleUrl, external: true }] : []),
    { label: "FAQs", href: "/policies/faqs" },
  ];
}
/** The WhatsApp chat link, or "" (button hidden) when no number is set. */
export const waLink = (number: string) => {
  const digits = number.replace(/\D/g, "");
  return digits ? `https://wa.me/${digits}` : "";
};
export const quickLinks = quickLinksFor(reviews.googleUrl);
