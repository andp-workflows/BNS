import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  DEFAULTS,
  FEATURED_MAX,
  FOUNDERS_MAX,
  GALLERY_MAX,
  IMAGE_MAX_BYTES,
  imageSize,
  HERO_IMAGES_MAX,
  CAROUSEL_PICK_MAX,
  PERSON_PHOTOS_MAX,
  PRODUCT_PHOTOS_MAX,
  sectionMedia,
  STORY_IMAGES_MAX,
  marketMessage,
  marketWarnings,
  POLICY_SLUGS,
  PolicySlug,
  Section,
  SECTION_LABEL,
  SECTIONS,
  SectionValues,
  sha256,
  sniffImage,
  socialUrl,
  withDefaults,
} from './content';
import {
  FaqDto,
  FounderDto,
  GalleryUpdateDto,
  PolicyDto,
  ReviewDto,
} from './website.dto';

type Tx = Prisma.TransactionClient | PrismaClient;

export interface Upload {
  buffer: Buffer;
  originalname: string;
  size: number;
}

/** Saved, plus any no-market warnings to show the Owner (never blocks the save). */
export interface Saved<T> {
  data: T;
  warning: string | null;
}

const day = (d: Date) => d.toISOString().slice(0, 10);
const PUBLIC_TTL_MS = 60_000;
export const REVIEWS_PAGE_SIZE = 20;

/**
 * TASK-23: everything the Owner manages under Settings → Website, and the public read the shop uses.
 * Every change is one transaction with its audit entry ("Updated Website", record Website → section).
 * The public content is cached for 60 s and dropped on every change.
 */
@Injectable()
export class WebsiteService {
  private publicCache: { until: number; value: unknown } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  dropPublicCache() {
    this.publicCache = null;
  }

  private audit(
    tx: Tx,
    actorId: string,
    area: Section | 'reviews' | 'faqs' | 'product-photos',
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null,
  ) {
    return AuditService.record(
      tx,
      actorId,
      'website.update',
      'Website',
      area,
      before ? { area: SECTION_LABEL[area], ...before } : null,
      after ? { area: SECTION_LABEL[area], ...after } : null,
      after && before ? ['area', ...Object.keys(after)] : undefined,
    );
  }

  // ---------- sections ----------
  async sections(db: Tx = this.prisma): Promise<SectionValues> {
    const rows = await db.siteContent.findMany();
    const by = new Map(rows.map((r) => [r.section, r.value]));
    const out = {} as Record<Section, unknown>;
    for (const s of SECTIONS) out[s] = withDefaults(s, by.get(s));
    return out as unknown as SectionValues;
  }

  /** Clean up a section before it is stored (trim; social handles become links). */
  private normalise<S extends Section>(
    section: S,
    value: SectionValues[S],
  ): SectionValues[S] {
    const trim = (o: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(o))
        if (typeof v === 'string') o[k] = v.trim();
      return o;
    };
    const v = structuredClone(value) as unknown as Record<string, unknown>;
    if (section === 'social') {
      trim(v);
      v.instagram = socialUrl('instagram', String(v.instagram));
      v.facebook = socialUrl('facebook', String(v.facebook));
      v.youtube = socialUrl('youtube', String(v.youtube));
      for (const k of ['instagram', 'facebook', 'youtube'] as const)
        if (v[k] && !/^https:\/\/\S+$/.test(v[k] as string))
          throw new BadRequestException(
            `${k[0].toUpperCase()}${k.slice(1)}: type a link starting with https:// or a handle like @bhininaturals`,
          );
    } else if (section === 'band') {
      v.messages = (v.messages as { text: string; visible: boolean }[]).map(
        (m) => ({ text: m.text.trim(), visible: m.visible }),
      );
    } else if (section !== 'policies') trim(v);
    return v as unknown as SectionValues[S];
  }

  async saveSection<S extends Section>(
    section: S,
    input: Partial<SectionValues[S]>,
    actorId: string,
  ): Promise<Saved<SectionValues[S]>> {
    // A field left out (an older screen or script) keeps its stored value.
    const stored = (await this.sections())[section];
    const value = this.normalise(section, {
      ...stored,
      ...Object.fromEntries(
        Object.entries(input).filter(([, v]) => v !== undefined),
      ),
    });
    const warning = marketMessage(
      marketWarnings(
        SECTION_LABEL[section],
        value as unknown as Record<string, unknown>,
      ),
    );
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.siteContent.findUnique({ where: { section } });
      const before = withDefaults(section, row?.value) as unknown as Record<
        string,
        unknown
      >;
      const used = sectionMedia(value);
      for (const id of used) await this.assertMedia(tx, id);
      await tx.siteContent.upsert({
        where: { section },
        create: {
          section,
          value: value as unknown as Prisma.InputJsonValue,
          updatedById: actorId,
        },
        update: {
          value: value as unknown as Prisma.InputJsonValue,
          updatedById: actorId,
        },
      });
      for (const id of sectionMedia(before))
        if (!used.includes(id)) await this.dropIfUnused(tx, id);
      await this.audit(
        tx,
        actorId,
        section,
        before,
        value as unknown as Record<string, unknown>,
      );
    });
    this.dropPublicCache();
    return { data: value, warning };
  }

  async savePolicy(slug: string, dto: PolicyDto, actorId: string) {
    if (!POLICY_SLUGS.includes(slug as PolicySlug))
      throw new NotFoundException('Unknown policy');
    const current = (await this.sections()).policies;
    const next = {
      ...current,
      [slug]: {
        title: dto.title.trim(),
        body: dto.body.replace(/\r\n/g, '\n').trim(),
        updatedOn: dto.updatedOn ? dto.updatedOn.slice(0, 10) : null,
      },
    };
    return this.saveSection('policies', next, actorId);
  }

  // ---------- media ----------
  /** Checks the bytes (JPG, PNG or WebP; 5 MB) and stores the picture. Same file twice = one asset. */
  async storeMedia(
    tx: Tx,
    file: Upload | undefined,
    actorId: string,
    alt = '',
    caption = '',
  ) {
    if (!file?.buffer?.length)
      throw new BadRequestException('Choose a picture to upload');
    if (file.buffer.length > IMAGE_MAX_BYTES)
      throw new BadRequestException(
        'The picture is larger than 5 MB. Save it smaller (for example 1600 px wide) and try again.',
      );
    const type = sniffImage(file.buffer);
    if (!type)
      throw new BadRequestException(
        'Only JPG, PNG or WebP pictures can be uploaded.',
      );
    const hash = sha256(file.buffer);
    const same = await tx.mediaAsset.findFirst({
      where: { sha256: hash, size: file.buffer.length },
      select: { id: true },
    });
    if (same) return { id: same.id, type, reused: true };
    const size = imageSize(file.buffer, type);
    const m = await tx.mediaAsset.create({
      data: {
        bytes: new Uint8Array(file.buffer),
        mimeType: type,
        size: file.buffer.length,
        width: size?.width ?? null,
        height: size?.height ?? null,
        sha256: hash,
        alt: alt.trim(),
        caption: caption.trim(),
        createdById: actorId,
      },
      select: { id: true },
    });
    return { id: m.id, type, reused: false };
  }

  async uploadMedia(file: Upload | undefined, actorId: string, alt = '') {
    const m = await this.prisma.$transaction((tx) =>
      this.storeMedia(tx, file, actorId, alt),
    );
    return { id: m.id, url: `/public/media/${m.id}` };
  }

  /** Removes a picture that nothing uses any more. */
  private async dropIfUnused(tx: Tx, mediaId: string | null | undefined) {
    if (!mediaId) return;
    const f = await tx.founder.count({
      where: {
        OR: [{ photoId: mediaId }, { morePhotoIds: { has: mediaId } }],
      },
    });
    const g = await tx.galleryImage.count({ where: { mediaId } });
    const p = await tx.productPhoto.count({ where: { mediaId } });
    const sections = await tx.siteContent.findMany({
      where: { section: { in: ['hero', 'story', 'seo'] } },
      select: { value: true },
    });
    const s = sections.some((x) => sectionMedia(x.value).includes(mediaId));
    if (!f && !g && !p && !s)
      await tx.mediaAsset.deleteMany({ where: { id: mediaId } });
  }

  async media(id: string) {
    const m = await this.prisma.mediaAsset.findUnique({
      where: { id },
      select: { bytes: true, mimeType: true, sha256: true, size: true },
    });
    if (!m) throw new NotFoundException('Picture not found');
    return m;
  }

  // ---------- reorder (founders, gallery, FAQs) ----------
  private async reorder(
    kind: 'founder' | 'galleryImage' | 'faq',
    area: Section | 'faqs',
    ids: string[],
    actorId: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const table = tx[kind] as unknown as {
        findMany(a: object): Promise<{ id: string }[]>;
        update(a: object): Promise<unknown>;
      };
      const rows = await table.findMany({
        select: { id: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      });
      const have = rows.map((r) => r.id);
      if (
        have.length !== ids.length ||
        [...have].sort().join() !== [...ids].sort().join()
      )
        throw new BadRequestException(
          'The list changed meanwhile: reload the page and try again',
        );
      for (const [i, id] of ids.entries())
        await table.update({ where: { id }, data: { sortOrder: i } });
      await this.audit(tx, actorId, area, { order: have }, { order: ids });
    });
    this.dropPublicCache();
  }

  // ---------- founders ----------
  private founderView(f: {
    id: string;
    name: string;
    role: string;
    bio: string;
    quote: string | null;
    photoId: string | null;
    morePhotoIds: string[];
    visible: boolean;
    sortOrder: number;
    photo?: { width: number | null; height: number | null; alt: string } | null;
  }) {
    return {
      id: f.id,
      name: f.name,
      role: f.role,
      bio: f.bio,
      quote: f.quote ?? '',
      photoId: f.photoId,
      morePhotoIds: f.morePhotoIds,
      photo: f.photoId
        ? {
            id: f.photoId,
            width: f.photo?.width ?? null,
            height: f.photo?.height ?? null,
          }
        : null,
      visible: f.visible,
      sortOrder: f.sortOrder,
    };
  }

  private founderData(dto: FounderDto) {
    return {
      name: dto.name.trim(),
      role: dto.role.trim(),
      bio: dto.bio.replace(/\r\n/g, '\n').trim(),
      quote: dto.quote?.trim() || null,
      photoId: dto.photoId ?? null,
      ...(dto.morePhotoIds ? { morePhotoIds: dto.morePhotoIds } : {}),
      visible: dto.visible,
    };
  }

  private async assertMedia(tx: Tx, id: string | null | undefined) {
    if (id && !(await tx.mediaAsset.count({ where: { id } })))
      throw new BadRequestException('Upload the photo again');
  }

  async createFounder(dto: FounderDto, actorId: string) {
    const data = this.founderData(dto);
    const f = await this.prisma.$transaction(async (tx) => {
      const n = await tx.founder.count();
      if (n >= FOUNDERS_MAX)
        throw new BadRequestException(
          `The website shows at most ${FOUNDERS_MAX} people. Delete one first.`,
        );
      for (const m of [data.photoId, ...(data.morePhotoIds ?? [])])
        await this.assertMedia(tx, m);
      const last = await tx.founder.aggregate({ _max: { sortOrder: true } });
      const row = await tx.founder.create({
        data: { ...data, sortOrder: (last._max.sortOrder ?? -1) + 1 },
        include: {
          photo: { select: { width: true, height: true, alt: true } },
        },
      });
      await this.audit(tx, actorId, 'founders', null, {
        added: row.name,
        ...data,
      });
      return row;
    });
    this.dropPublicCache();
    return this.warned(this.founderView(f), 'Founders and team', {
      name: data.name,
      role: data.role,
      bio: data.bio,
      quote: data.quote,
    });
  }

  async updateFounder(id: string, dto: FounderDto, actorId: string) {
    const data = this.founderData(dto);
    const f = await this.prisma.$transaction(async (tx) => {
      const before = await tx.founder.findUnique({ where: { id } });
      if (!before) throw new NotFoundException('Person not found');
      for (const m of [data.photoId, ...(data.morePhotoIds ?? [])])
        await this.assertMedia(tx, m);
      const row = await tx.founder.update({
        where: { id },
        data,
        include: {
          photo: { select: { width: true, height: true, alt: true } },
        },
      });
      for (const m of [before.photoId, ...before.morePhotoIds])
        if (m && m !== row.photoId && !row.morePhotoIds.includes(m))
          await this.dropIfUnused(tx, m);
      await this.audit(
        tx,
        actorId,
        'founders',
        { person: before.name, ...before },
        { person: row.name, ...data },
      );
      return row;
    });
    this.dropPublicCache();
    return this.warned(this.founderView(f), 'Founders and team', {
      name: data.name,
      role: data.role,
      bio: data.bio,
      quote: data.quote,
    });
  }

  async deleteFounder(id: string, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      const f = await tx.founder.findUnique({ where: { id } });
      if (!f) throw new NotFoundException('Person not found');
      await tx.founder.delete({ where: { id } });
      for (const m of [f.photoId, ...f.morePhotoIds])
        await this.dropIfUnused(tx, m);
      await this.audit(tx, actorId, 'founders', { deleted: f.name }, null);
    });
    this.dropPublicCache();
    return { deleted: true };
  }

  reorderFounders(ids: string[], actorId: string) {
    return this.reorder('founder', 'founders', ids, actorId);
  }

  // ---------- product photos (TASK-30) ----------
  private static photoSelect = {
    id: true,
    productId: true,
    mediaId: true,
    alt: true,
    sortOrder: true,
  } as const;

  private listPhotos(tx: Tx, productId: string) {
    return tx.productPhoto.findMany({
      where: { productId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: WebsiteService.photoSelect,
    });
  }

  private async productLabel(tx: Tx, id: string) {
    const p = await tx.product.findUnique({
      where: { id },
      select: { productName: true, variantOrSize: true },
    });
    if (!p) throw new NotFoundException('Product not found');
    return `${p.productName} ${p.variantOrSize}`.trim();
  }

  async productPhotos(productId: string) {
    await this.productLabel(this.prisma, productId);
    return this.listPhotos(this.prisma, productId);
  }

  async addProductPhoto(
    productId: string,
    file: Upload | undefined,
    alt: string,
    actorId: string,
  ) {
    const row = await this.prisma.$transaction(async (tx) => {
      const product = await this.productLabel(tx, productId);
      // One at a time per product, so two uploads cannot pass the limit together.
      await tx.$queryRaw`SELECT "id" FROM "products" WHERE "id" = ${productId} FOR UPDATE`;
      const have = await this.listPhotos(tx, productId);
      if (have.length >= PRODUCT_PHOTOS_MAX)
        throw new BadRequestException(
          `A product has at most ${PRODUCT_PHOTOS_MAX} photos. Delete one first.`,
        );
      const m = await this.storeMedia(tx, file, actorId, alt);
      if (have.some((p) => p.mediaId === m.id))
        throw new BadRequestException('This product already has that photo.');
      const photo = await tx.productPhoto.create({
        data: {
          productId,
          mediaId: m.id,
          alt: alt.trim(),
          sortOrder: (have.at(-1)?.sortOrder ?? -1) + 1,
        },
        select: WebsiteService.photoSelect,
      });
      await this.audit(tx, actorId, 'product-photos', null, {
        product,
        added: photo.alt,
      });
      return photo;
    });
    this.dropPublicCache();
    return this.warned(row, 'Product photos', { alt: row.alt });
  }

  async updateProductPhoto(id: string, alt: string, actorId: string) {
    const row = await this.prisma.$transaction(async (tx) => {
      const before = await tx.productPhoto.findUnique({ where: { id } });
      if (!before) throw new NotFoundException('Photo not found');
      const product = await this.productLabel(tx, before.productId);
      const photo = await tx.productPhoto.update({
        where: { id },
        data: { alt: alt.trim() },
        select: WebsiteService.photoSelect,
      });
      await this.audit(
        tx,
        actorId,
        'product-photos',
        { product, alt: before.alt },
        { product, alt: photo.alt },
      );
      return photo;
    });
    this.dropPublicCache();
    return this.warned(row, 'Product photos', { alt: row.alt });
  }

  async reorderProductPhotos(
    productId: string,
    ids: string[],
    actorId: string,
  ) {
    const rows = await this.prisma.$transaction(async (tx) => {
      const product = await this.productLabel(tx, productId);
      const have = await this.listPhotos(tx, productId);
      if (
        have.length !== ids.length ||
        have
          .map((p) => p.id)
          .sort()
          .join() !== [...ids].sort().join()
      )
        throw new BadRequestException(
          'The photos changed meanwhile: reload the page and try again',
        );
      for (const [i, id] of ids.entries())
        await tx.productPhoto.update({
          where: { id },
          data: { sortOrder: i },
        });
      const now = await this.listPhotos(tx, productId);
      await this.audit(
        tx,
        actorId,
        'product-photos',
        { product, order: have.map((p) => p.alt) },
        { product, order: now.map((p) => p.alt) },
      );
      return now;
    });
    this.dropPublicCache();
    return rows;
  }

  async deleteProductPhoto(id: string, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      const p = await tx.productPhoto.findUnique({ where: { id } });
      if (!p) throw new NotFoundException('Photo not found');
      const product = await this.productLabel(tx, p.productId);
      await tx.productPhoto.delete({ where: { id } });
      await this.dropIfUnused(tx, p.mediaId);
      await this.audit(
        tx,
        actorId,
        'product-photos',
        { product, deleted: p.alt },
        null,
      );
    });
    this.dropPublicCache();
    return { deleted: true };
  }

  // ---------- gallery ----------
  private galleryView(g: {
    id: string;
    mediaId: string;
    caption: string;
    alt: string;
    visible: boolean;
    sortOrder: number;
    media?: { width: number | null; height: number | null; size: number };
  }) {
    return {
      id: g.id,
      mediaId: g.mediaId,
      caption: g.caption,
      alt: g.alt,
      visible: g.visible,
      sortOrder: g.sortOrder,
      width: g.media?.width ?? null,
      height: g.media?.height ?? null,
      size: g.media?.size ?? null,
    };
  }

  async addGalleryImage(
    file: Upload | undefined,
    alt: string,
    caption: string,
    actorId: string,
  ) {
    if (!alt?.trim())
      throw new BadRequestException(
        'Alt text is required: describe the picture for people who cannot see it',
      );
    const g = await this.prisma.$transaction(async (tx) => {
      if ((await tx.galleryImage.count()) >= GALLERY_MAX)
        throw new BadRequestException(
          `The gallery holds at most ${GALLERY_MAX} pictures. Delete one first.`,
        );
      const m = await this.storeMedia(tx, file, actorId, alt, caption);
      const last = await tx.galleryImage.aggregate({
        _max: { sortOrder: true },
      });
      const row = await tx.galleryImage.create({
        data: {
          mediaId: m.id,
          alt: alt.trim(),
          caption: (caption ?? '').trim(),
          sortOrder: (last._max.sortOrder ?? -1) + 1,
        },
        include: {
          media: { select: { width: true, height: true, size: true } },
        },
      });
      await this.audit(tx, actorId, 'gallery', null, {
        added: row.alt,
        caption: row.caption,
      });
      return row;
    });
    this.dropPublicCache();
    return this.warned(this.galleryView(g), 'Gallery', {
      caption: g.caption,
      alt: g.alt,
    });
  }

  async updateGalleryImage(id: string, dto: GalleryUpdateDto, actorId: string) {
    const g = await this.prisma.$transaction(async (tx) => {
      const before = await tx.galleryImage.findUnique({ where: { id } });
      if (!before) throw new NotFoundException('Picture not found');
      const row = await tx.galleryImage.update({
        where: { id },
        data: {
          caption: dto.caption.trim(),
          alt: dto.alt.trim(),
          visible: dto.visible,
        },
        include: {
          media: { select: { width: true, height: true, size: true } },
        },
      });
      await this.audit(
        tx,
        actorId,
        'gallery',
        { picture: before.alt, ...before },
        {
          picture: row.alt,
          caption: row.caption,
          alt: row.alt,
          visible: row.visible,
        },
      );
      return row;
    });
    this.dropPublicCache();
    return this.warned(this.galleryView(g), 'Gallery', {
      caption: g.caption,
      alt: g.alt,
    });
  }

  async deleteGalleryImage(id: string, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      const g = await tx.galleryImage.findUnique({ where: { id } });
      if (!g) throw new NotFoundException('Picture not found');
      await tx.galleryImage.delete({ where: { id } });
      await this.dropIfUnused(tx, g.mediaId);
      await this.audit(tx, actorId, 'gallery', { deleted: g.alt }, null);
    });
    this.dropPublicCache();
    return { deleted: true };
  }

  reorderGallery(ids: string[], actorId: string) {
    return this.reorder('galleryImage', 'gallery', ids, actorId);
  }

  // ---------- reviews ----------
  private reviewView(r: {
    id: string;
    name: string;
    productId: string | null;
    stars: number;
    text: string;
    reviewedOn: Date;
    source: string;
    visible: boolean;
    featured: boolean;
    product?: {
      productName: string;
      variantOrSize: string;
      sku: string;
    } | null;
  }) {
    return {
      id: r.id,
      name: r.name,
      productId: r.productId,
      product: r.product
        ? `${r.product.productName} ${r.product.variantOrSize}`.trim()
        : null,
      sku: r.product?.sku ?? null,
      stars: r.stars,
      text: r.text,
      reviewedOn: day(r.reviewedOn),
      source: r.source,
      visible: r.visible,
      featured: r.featured,
    };
  }

  private reviewData(dto: ReviewDto) {
    return {
      name: dto.name.trim(),
      productId: dto.productId ?? null,
      stars: dto.stars,
      text: dto.text.replace(/\r\n/g, '\n').trim(),
      reviewedOn: new Date(`${dto.reviewedOn.slice(0, 10)}T00:00:00Z`),
      source: dto.source,
      visible: dto.visible,
      featured: dto.featured,
    };
  }

  private async checkReview(
    tx: Tx,
    data: ReturnType<WebsiteService['reviewData']>,
    id?: string,
  ) {
    if (
      data.productId &&
      !(await tx.product.count({ where: { id: data.productId } }))
    )
      throw new BadRequestException('Pick the product again');
    if (data.featured) {
      const n = await tx.review.count({
        where: { featured: true, ...(id ? { id: { not: id } } : {}) },
      });
      if (n >= FEATURED_MAX)
        throw new BadRequestException(
          `Home shows at most ${FEATURED_MAX} featured reviews. Turn one off first.`,
        );
    }
  }

  private static reviewInclude = {
    product: { select: { productName: true, variantOrSize: true, sku: true } },
  } as const;

  async reviews() {
    const rows = await this.prisma.review.findMany({
      orderBy: [{ reviewedOn: 'desc' }, { createdAt: 'desc' }],
      include: WebsiteService.reviewInclude,
    });
    return rows.map((r) => this.reviewView(r));
  }

  async createReview(dto: ReviewDto, actorId: string) {
    const data = this.reviewData(dto);
    const r = await this.prisma.$transaction(async (tx) => {
      await this.checkReview(tx, data);
      const row = await tx.review.create({
        data,
        include: WebsiteService.reviewInclude,
      });
      await this.audit(tx, actorId, 'reviews', null, {
        added: `${row.name}, ${row.stars} stars`,
        ...data,
      });
      return row;
    });
    this.dropPublicCache();
    return this.warned(this.reviewView(r), 'Customer reviews', {
      name: data.name,
      text: data.text,
    });
  }

  async updateReview(id: string, dto: ReviewDto, actorId: string) {
    const data = this.reviewData(dto);
    const r = await this.prisma.$transaction(async (tx) => {
      const before = await tx.review.findUnique({ where: { id } });
      if (!before) throw new NotFoundException('Review not found');
      await this.checkReview(tx, data, id);
      const row = await tx.review.update({
        where: { id },
        data,
        include: WebsiteService.reviewInclude,
      });
      await this.audit(
        tx,
        actorId,
        'reviews',
        { review: before.name, ...before },
        { review: row.name, ...data },
      );
      return row;
    });
    this.dropPublicCache();
    return this.warned(this.reviewView(r), 'Customer reviews', {
      name: data.name,
      text: data.text,
    });
  }

  async deleteReview(id: string, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.review.findUnique({ where: { id } });
      if (!r) throw new NotFoundException('Review not found');
      await tx.review.delete({ where: { id } });
      await this.audit(
        tx,
        actorId,
        'reviews',
        { deleted: `${r.name}, ${r.stars} stars` },
        null,
      );
    });
    this.dropPublicCache();
    return { deleted: true };
  }

  /** Average and count of the visible reviews (optionally of one product). */
  async reviewStats(db: Tx = this.prisma, productId?: string) {
    const a = await db.review.aggregate({
      where: { visible: true, ...(productId ? { productId } : {}) },
      _avg: { stars: true },
      _count: { _all: true },
    });
    const count = a._count._all;
    return {
      count,
      average: count ? Math.round((a._avg.stars ?? 0) * 10) / 10 : null,
    };
  }

  // ---------- FAQs ----------
  private faqView(f: {
    id: string;
    question: string;
    answer: string;
    visible: boolean;
    sortOrder: number;
  }) {
    return {
      id: f.id,
      question: f.question,
      answer: f.answer,
      visible: f.visible,
      sortOrder: f.sortOrder,
    };
  }

  async createFaq(dto: FaqDto, actorId: string) {
    const data = {
      question: dto.question.trim(),
      answer: dto.answer.trim(),
      visible: dto.visible,
    };
    const f = await this.prisma.$transaction(async (tx) => {
      if ((await tx.faq.count()) >= 100)
        throw new BadRequestException('At most 100 FAQs');
      const last = await tx.faq.aggregate({ _max: { sortOrder: true } });
      const row = await tx.faq.create({
        data: { ...data, sortOrder: (last._max.sortOrder ?? -1) + 1 },
      });
      await this.audit(tx, actorId, 'faqs', null, {
        added: row.question,
        ...data,
      });
      return row;
    });
    this.dropPublicCache();
    return this.warned(this.faqView(f), 'FAQs', data);
  }

  async updateFaq(id: string, dto: FaqDto, actorId: string) {
    const data = {
      question: dto.question.trim(),
      answer: dto.answer.trim(),
      visible: dto.visible,
    };
    const f = await this.prisma.$transaction(async (tx) => {
      const before = await tx.faq.findUnique({ where: { id } });
      if (!before) throw new NotFoundException('FAQ not found');
      const row = await tx.faq.update({ where: { id }, data });
      await this.audit(
        tx,
        actorId,
        'faqs',
        { faq: before.question, ...before },
        { faq: row.question, ...data },
      );
      return row;
    });
    this.dropPublicCache();
    return this.warned(this.faqView(f), 'FAQs', data);
  }

  async deleteFaq(id: string, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      const f = await tx.faq.findUnique({ where: { id } });
      if (!f) throw new NotFoundException('FAQ not found');
      await tx.faq.delete({ where: { id } });
      await this.audit(tx, actorId, 'faqs', { deleted: f.question }, null);
    });
    this.dropPublicCache();
    return { deleted: true };
  }

  reorderFaqs(ids: string[], actorId: string) {
    return this.reorder('faq', 'faqs', ids, actorId);
  }

  private warned<T>(
    data: T,
    where: string,
    fields: Record<string, unknown>,
  ): Saved<T> {
    return { data, warning: marketMessage(marketWarnings(where, fields)) };
  }

  // ---------- the Owner's view (everything, hidden items included) ----------
  async adminView() {
    const [sections, founders, gallery, reviews, faqs, stats] =
      await Promise.all([
        this.sections(),
        this.prisma.founder.findMany({
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: {
            photo: { select: { width: true, height: true, alt: true } },
          },
        }),
        this.prisma.galleryImage.findMany({
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: {
            media: { select: { width: true, height: true, size: true } },
          },
        }),
        this.reviews(),
        this.prisma.faq.findMany({
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        }),
        this.reviewStats(),
      ]);
    return {
      ...sections,
      people: founders.map((f) => this.founderView(f)),
      pictures: gallery.map((g) => this.galleryView(g)),
      reviews,
      reviewStats: stats,
      faqs: faqs.map((f) => this.faqView(f)),
      limits: {
        founders: FOUNDERS_MAX,
        gallery: GALLERY_MAX,
        featured: FEATURED_MAX,
        imageBytes: IMAGE_MAX_BYTES,
        heroImages: HERO_IMAGES_MAX,
        storyImages: STORY_IMAGES_MAX,
        personPhotos: PERSON_PHOTOS_MAX,
        productPhotos: PRODUCT_PHOTOS_MAX,
        carousel: CAROUSEL_PICK_MAX,
      },
      defaults: DEFAULTS,
    };
  }

  // ---------- public (the shop) ----------
  /** Visible items only, no internal fields. Cached for 60 s; any change drops the cache. */
  async publicContent() {
    if (this.publicCache && Date.now() < this.publicCache.until)
      return this.publicCache.value;
    const s = await this.sections();
    const [founders, gallery, featured, faqs, stats, photos] =
      await Promise.all([
        this.prisma.founder.findMany({
          where: { visible: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: {
            photo: { select: { width: true, height: true, alt: true } },
          },
        }),
        this.prisma.galleryImage.findMany({
          where: { visible: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          include: {
            media: { select: { width: true, height: true, size: true } },
          },
        }),
        this.prisma.review.findMany({
          where: { visible: true, featured: true },
          orderBy: [{ reviewedOn: 'desc' }, { createdAt: 'desc' }],
          take: FEATURED_MAX,
          include: WebsiteService.reviewInclude,
        }),
        this.prisma.faq.findMany({
          where: { visible: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        }),
        this.reviewStats(),
        this.prisma.productPhoto.findMany({
          where: { product: { isActive: true, isWebsiteAvailable: true } },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          select: { productId: true, mediaId: true, alt: true },
        }),
      ]);
    const productPhotos: Record<string, { id: string; alt: string }[]> = {};
    for (const p of photos)
      (productPhotos[p.productId] ??= []).push({ id: p.mediaId, alt: p.alt });
    const value = {
      hero: s.hero,
      carousel: s.carousel,
      headings: s.headings,
      footer: s.footer,
      seo: s.seo,
      productPhotos,
      brand: s.brand,
      social: s.social,
      band: {
        speed: s.band.speed,
        // Switched off: no messages, so the website shows no band.
        messages: s.band.enabled
          ? s.band.messages.filter((m) => m.visible).map((m) => m.text)
          : [],
      },
      story: s.story,
      founders: {
        heading: s.founders.heading,
        people: founders.map((f) => ({
          id: f.id,
          name: f.name,
          role: f.role,
          bio: f.bio,
          quote: f.quote ?? '',
          photo: f.photoId
            ? {
                id: f.photoId,
                width: f.photo?.width ?? null,
                height: f.photo?.height ?? null,
              }
            : null,
          morePhotos: f.morePhotoIds,
        })),
      },
      gallery: {
        onStory: s.gallery.onStory,
        onHome: s.gallery.onHome,
        images: gallery.map((g) => ({
          id: g.mediaId,
          caption: g.caption,
          alt: g.alt,
          width: g.media?.width ?? null,
          height: g.media?.height ?? null,
        })),
      },
      reviews: {
        ...stats,
        featured: featured.map((r) => this.publicReview(r)),
      },
      faqs: faqs.map((f) => ({ q: f.question, a: f.answer })),
      policies: s.policies,
    };
    this.publicCache = { until: Date.now() + PUBLIC_TTL_MS, value };
    return value;
  }

  private publicReview(r: {
    id: string;
    name: string;
    productId: string | null;
    stars: number;
    text: string;
    reviewedOn: Date;
    product?: { productName: string; variantOrSize: string } | null;
  }) {
    return {
      id: r.id,
      name: r.name,
      stars: r.stars,
      text: r.text,
      date: day(r.reviewedOn),
      productId: r.productId,
      product: r.product
        ? `${r.product.productName} ${r.product.variantOrSize}`.trim()
        : null,
    };
  }

  /** Visible reviews, newest first, 20 a page; optionally of one product. */
  async publicReviews(page = 1, productId?: string) {
    const where = { visible: true, ...(productId ? { productId } : {}) };
    const [rows, stats] = await Promise.all([
      this.prisma.review.findMany({
        where,
        orderBy: [{ reviewedOn: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * REVIEWS_PAGE_SIZE,
        take: REVIEWS_PAGE_SIZE,
        include: WebsiteService.reviewInclude,
      }),
      this.reviewStats(this.prisma, productId),
    ]);
    return {
      ...stats,
      page,
      pageSize: REVIEWS_PAGE_SIZE,
      items: rows.map((r) => this.publicReview(r)),
    };
  }
}
