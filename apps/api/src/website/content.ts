import { createHash } from 'crypto';

/**
 * TASK-23: website content the Owner manages in OPS (Settings → Website).
 * One `site_content` row per section; lists (founders, gallery, reviews, FAQs) have their own tables.
 * The defaults are today's `apps/shop/content/shop.config.ts` placeholders (migration 26 inserts the same).
 */

export const SECTIONS = [
  'brand',
  'social',
  'band',
  'story',
  'founders',
  'gallery',
  'policies',
  'hero',
  'carousel',
  'headings',
  'footer',
  'seo',
] as const;
export type Section = (typeof SECTIONS)[number];

export const SECTION_LABEL: Record<
  Section | 'reviews' | 'faqs' | 'product-photos',
  string
> = {
  brand: 'Brand and contact',
  social: 'Social and review links',
  band: 'Top band',
  story: 'Our Story',
  founders: 'Founders and team',
  gallery: 'Gallery',
  policies: 'Policies',
  reviews: 'Customer reviews',
  faqs: 'FAQs',
  hero: 'Hero (top of Home)',
  carousel: 'Moving products on Home',
  headings: 'Titles on Home',
  footer: 'Trust boxes and footer',
  seo: 'Google and sharing',
  'product-photos': 'Product photos',
};

export interface Brand {
  displayName: string;
  /** The line under the logo in the footer. */
  tagline: string;
  email: string;
  phone: string;
  whatsapp: string;
  address: string;
  mapUrl: string;
}
export interface Social {
  instagram: string;
  facebook: string;
  googleReviews: string;
  youtube: string;
}
export type BandSpeed = 'slow' | 'normal' | 'fast';
export interface Band {
  enabled: boolean;
  speed: BandSpeed;
  messages: { text: string; visible: boolean }[];
}
export interface Story {
  title: string;
  intro: string;
  story: string;
  howWeMake: string;
  storyHeading: string;
  makeHeading: string;
  pictures: SectionPicture[];
}
/** A picture used by a section (its bytes are a MediaAsset). */
export interface SectionPicture {
  id: string;
  alt: string;
  caption: string;
}
export interface Hero {
  label: string;
  /** Lines are kept. */
  headline: string;
  text: string;
  button1: string;
  link1: string;
  button2: string;
  link2: string;
  images: SectionPicture[];
  /** The product in the small tile; empty: automatic. */
  productId: string;
  storyLabel: string;
  storyTitle: string;
  /** Empty: "Meet the founder(s)", by the number of people. */
  storyLink: string;
  featureTitle: string;
  featureText: string;
}
export type CarouselPick = 'auto' | 'newest' | 'featured';
export interface Carousel {
  enabled: boolean;
  title: string;
  pick: CarouselPick;
  productIds: string[];
  speed: BandSpeed;
}
export interface Headings {
  categories: string;
  freshLabel: string;
  fresh: string;
  reviews: string;
  gallery: string;
}
export interface Footer {
  trust: { title: string; text: string }[];
  /** Bottom right; empty: "Secure payments by …". */
  note: string;
}
export interface Seo {
  title: string;
  description: string;
  image: SectionPicture | null;
}
export interface FoundersSettings {
  /** Empty: automatic ("Meet the founder" for one visible person, "Meet the founders" for more). */
  heading: string;
}
export interface GallerySettings {
  onStory: boolean;
  onHome: boolean;
}
export const POLICY_SLUGS = ['shipping', 'refund', 'privacy', 'terms'] as const;
export type PolicySlug = (typeof POLICY_SLUGS)[number];
export interface Policy {
  title: string;
  body: string;
  updatedOn: string | null;
}
export type Policies = Record<PolicySlug, Policy>;

export interface SectionValues {
  brand: Brand;
  social: Social;
  band: Band;
  story: Story;
  founders: FoundersSettings;
  gallery: GallerySettings;
  policies: Policies;
  hero: Hero;
  carousel: Carousel;
  headings: Headings;
  footer: Footer;
  seo: Seo;
}

export const DEFAULTS: SectionValues = {
  brand: {
    displayName: 'Bhini Naturals',
    tagline: 'Natural care, made by hand in Pune.',
    email: '[From Bhini: email]',
    phone: '[From Bhini: phone]',
    whatsapp: '919000000000',
    address: '[From Bhini: address]',
    mapUrl: 'https://maps.example.com/?q=Bhini+Naturals+Pune',
  },
  social: {
    instagram: 'https://instagram.com/example',
    facebook: 'https://facebook.com/example',
    googleReviews: 'https://g.page/r/example/review',
    youtube: '',
  },
  band: {
    enabled: true,
    speed: 'normal',
    messages: [
      { text: 'Handmade in small batches in Pune', visible: true },
      {
        text: 'Every pack shows its batch and best-before date',
        visible: true,
      },
      { text: 'Free delivery in Pune (demo rule)', visible: true },
    ],
  },
  story: {
    title: 'Our Story',
    intro: '[From Bhini: one line on who we are]',
    story: '[From Bhini: brand story]',
    howWeMake:
      'Small batches, made by hand in Pune. Every pack carries its batch number and best-before date.\n\n[From Bhini: how the products are made]',
    storyHeading: 'How it started',
    makeHeading: 'How we make it',
    pictures: [],
  },
  founders: { heading: '' },
  hero: {
    label: 'Fresh batches every week',
    headline: 'Small-batch care,\nmade fresh in Pune.',
    text: 'Cold-process soaps, hair oils, henna and lip care. Every pack tells you its batch and best-before date.',
    button1: 'Shop now',
    link1: '/shop',
    button2: 'Our story',
    link2: '/about',
    images: [],
    productId: '',
    storyLabel: 'Our story',
    storyTitle: 'Made by hand,\nbatch by batch.',
    storyLink: '',
    featureTitle: 'Best-before on\nevery pack',
    featureText: 'See the batch before you buy.',
  },
  carousel: {
    enabled: true,
    title: 'Our products',
    pick: 'auto',
    productIds: [],
    speed: 'normal',
  },
  headings: {
    categories: 'Shop by category',
    freshLabel: 'Live from our stock',
    fresh: 'Fresh this week',
    reviews: 'What customers say',
    gallery: 'From our workshop',
  },
  footer: {
    trust: [
      {
        title: 'Small batches, tracked',
        text: 'Made, packed and recorded by batch',
      },
      { title: 'Best-before on every pack', text: 'Shown before you buy' },
      {
        title: 'Secure UPI & card payments',
        text: 'Through [payment gateway]',
      },
      { title: 'Handmade in Pune', text: '[From Bhini: brand story]' },
    ],
    note: '',
  },
  seo: {
    title: 'Bhini Naturals | Small-batch care, made fresh in Pune',
    description:
      'Cold-process soaps, hair oils, henna and lip care, handmade in small batches in Pune.',
    image: null,
  },
  gallery: { onStory: true, onHome: false },
  policies: {
    shipping: {
      title: 'Shipping & Returns',
      body: 'Orders are packed and dispatched after payment.\n\nFree delivery in Pune (demo rule).\n\n[From Bhini: delivery areas, charges and timelines]\n\n[From Bhini: returns policy]',
      updatedOn: null,
    },
    refund: {
      title: 'Refund Policy',
      body: '[From Bhini: refund policy]',
      updatedOn: null,
    },
    privacy: {
      title: 'Privacy Policy',
      body: 'We use your mobile number to find your orders, and your address to deliver them.\n\nYour bag, wishlist and recently viewed products are kept on this device only.\n\n[From Bhini: privacy policy]',
      updatedOn: null,
    },
    terms: {
      title: 'Terms & Conditions',
      body: '[From Bhini: terms and conditions]',
      updatedOn: null,
    },
  },
};

/** A stored value merged over the defaults (a missing or malformed field falls back). */
export function withDefaults<S extends Section>(
  section: S,
  stored: unknown,
): SectionValues[S] {
  const base = DEFAULTS[section];
  if (!stored || typeof stored !== 'object' || Array.isArray(stored))
    return structuredClone(base);
  const out = structuredClone(base) as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
    if (!(k in out)) continue;
    const d = out[k];
    if (section === 'policies' && d && typeof d === 'object') {
      out[k] = { ...d, ...(v && typeof v === 'object' ? v : {}) };
    } else if (section === 'seo' && k === 'image') out[k] = v;
    else if (Array.isArray(d) ? Array.isArray(v) : typeof v === typeof d)
      out[k] = v;
  }
  return out as unknown as SectionValues[S];
}

// ---------- the no-market rule (TASK-21, D86): warn, never block ----------
export const MARKET_WORDS =
  /\b(farmers?'?|market|markets|stall|stalls|venue|venues)\b/i;

/** Every text field that mentions the farmers market, as "Founders → Bio". */
export function marketWarnings(
  where: string,
  fields: Record<string, unknown>,
): string[] {
  const out: string[] = [];
  const walk = (label: string, v: unknown) => {
    if (typeof v === 'string') {
      if (MARKET_WORDS.test(v)) out.push(label);
    } else if (Array.isArray(v))
      v.forEach((x, i) => walk(`${label} ${i + 1}`, x));
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) walk(`${label} → ${k}`, x);
  };
  for (const [k, v] of Object.entries(fields)) walk(`${where} → ${k}`, v);
  return out;
}
export const marketMessage = (fields: string[]) =>
  fields.length
    ? `The website does not mention the farmers market (D86). Please reword: ${fields.join(', ')}.`
    : null;

/** The MediaAsset ids a section uses. */
export function sectionMedia(value: unknown): string[] {
  const v = value as {
    images?: SectionPicture[];
    pictures?: SectionPicture[];
    image?: SectionPicture | null;
  };
  return [
    ...(v.images ?? []),
    ...(v.pictures ?? []),
    ...(v.image ? [v.image] : []),
  ].map((p) => p.id);
}

// ---------- social links: a handle becomes a URL ----------
const HANDLE = /^@?([A-Za-z0-9._-]{1,60})$/;
export function socialUrl(
  kind: 'instagram' | 'facebook' | 'youtube',
  input: string,
): string {
  const v = input.trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v.replace(/^http:\/\//i, 'https://');
  const m = HANDLE.exec(v);
  if (!m) return v;
  const host = {
    instagram: 'https://instagram.com/',
    facebook: 'https://facebook.com/',
    youtube: 'https://youtube.com/@',
  }[kind];
  return host + m[1];
}

// ---------- images: magic bytes, never the extension ----------
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const GALLERY_MAX = 30;
export const FOUNDERS_MAX = 6;
export const FEATURED_MAX = 6;
export const HERO_IMAGES_MAX = 5;
export const STORY_IMAGES_MAX = 4;
export const PERSON_PHOTOS_MAX = 3;
export const PRODUCT_PHOTOS_MAX = 6;
export const CAROUSEL_PICK_MAX = 20;

export function sniffImage(buf: Buffer): ImageType | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    return 'image/jpeg';
  if (
    buf.length >= 8 &&
    buf
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return 'image/png';
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'image/webp';
  return null;
}

/** Width and height from the file header (cheap; no image library). Null when unknown. */
export function imageSize(
  buf: Buffer,
  type: ImageType,
): { width: number; height: number } | null {
  try {
    if (type === 'image/png' && buf.length >= 24)
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (type === 'image/webp' && buf.length >= 30) {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8 ')
        return {
          width: buf.readUInt16LE(26) & 0x3fff,
          height: buf.readUInt16LE(28) & 0x3fff,
        };
      if (chunk === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
      }
      if (chunk === 'VP8X')
        return {
          width: 1 + buf.readUIntLE(24, 3),
          height: 1 + buf.readUIntLE(27, 3),
        };
    }
    if (type === 'image/jpeg') {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) {
          i++;
          continue;
        }
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (
          marker >= 0xc0 &&
          marker <= 0xcf &&
          ![0xc4, 0xc8, 0xcc].includes(marker)
        )
          return {
            height: buf.readUInt16BE(i + 5),
            width: buf.readUInt16BE(i + 7),
          };
        i += 2 + len;
      }
    }
  } catch {
    /* unknown */
  }
  return null;
}

export const sha256 = (buf: Buffer) =>
  createHash('sha256').update(buf).digest('hex');

/** Words in a bio, for the 80–150 word guidance. */
export const wordCount = (s: string) =>
  s.trim() ? s.trim().split(/\s+/).length : 0;
