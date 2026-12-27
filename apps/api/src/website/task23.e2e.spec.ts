import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from '../app.module';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { XLSX_TYPE } from '../excel/sheet';

/**
 * TASK-23: Settings → Website. Owner CRUD of every section, Staff 403, the public read (visible only,
 * no internal fields), pictures (type by magic bytes, size, SVG refused, cache headers, ETag), reorder,
 * review stats, the Excel review round trip and the activity log. Gated by TASK23_E2E=1 on a
 * disposable DATABASE_URL (all migrations applied). Synthetic data only.
 */
const describeDatabase =
  process.env.TASK23_E2E === '1' ? describe : describe.skip;

jest.setTimeout(300_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const binary = (res: Res, cb: (e: Error | null, b: Buffer) => void) => {
  const parts: Buffer[] = [];
  res.on('data', (c: Buffer) => parts.push(c));
  res.on('end', () => cb(null, Buffer.concat(parts)));
};
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
);
const WEBP = Buffer.from(
  'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==',
  'base64',
);
const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><script>alert(1)</script></svg>',
);

interface Person {
  id: string;
  name: string;
  visible: boolean;
}
interface PublicContent {
  brand: Record<string, string>;
  social: Record<string, string>;
  band: { speed: string; messages: string[] };
  story: Record<string, string>;
  founders: { heading: string; people: Record<string, unknown>[] };
  gallery: {
    onStory: boolean;
    onHome: boolean;
    images: Record<string, unknown>[];
  };
  reviews: {
    count: number;
    average: number | null;
    featured: Record<string, unknown>[];
  };
  faqs: { q: string; a: string }[];
  policies: Record<
    string,
    { title: string; body: string; updatedOn: string | null }
  >;
}

describeDatabase('TASK-23 Website settings (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  const id: Record<string, string> = {};

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  const pub = async () =>
    body<PublicContent>(await api().get('/public/site-content'));
  const review = (more: Record<string, unknown> = {}) => ({
    name: 'Test R.',
    productId: null,
    stars: 5,
    text: 'Synthetic review text for the test.',
    reviewedOn: '2026-11-20',
    source: 'Direct',
    visible: true,
    featured: false,
    ...more,
  });

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 23 Owner',
        email: 'task23-owner@example.com',
        password: await bcrypt.hash(password, 10),
        role: 'ADMIN',
      },
    });
    id.owner = o.id;
    const p = await prisma.product.create({
      data: {
        sku: 'TEST-T23-SOAP',
        normalizedKey: 'test t23 soap|80 g',
        productName: 'Test T23 Soap',
        variantOrSize: '80 g',
        sellingPrice: 150,
        approvalStatus: 'APPROVED',
        isWebsiteAvailable: true,
      },
    });
    id.product = p.id;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
    owner = await login('task23-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 23 Staff',
      email: 'task23-staff@example.com',
      password,
    });
    staff = await login('task23-staff@example.com');
  });

  afterAll(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('W1 the migration copied today’s website content; Staff get 403 everywhere; the public read needs no login', async () => {
    for (const [m, path] of [
      ['get', '/website'],
      ['put', '/website/brand'],
      ['post', '/website/founders'],
      ['post', '/website/reviews'],
      ['get', '/website/reviews/template'],
      ['post', '/website/media'],
      ['put', '/website/faqs/order'],
    ] as const)
      expect((await api()[m](path).set(as(staff)).send({})).status).toBe(403);
    expect((await api().get('/website')).status).toBe(401);
    const v = body<{
      brand: Record<string, string>;
      people: Person[];
      faqs: unknown[];
      band: { messages: unknown[] };
    }>(await api().get('/website').set(as(owner)));
    expect(v.brand.email).toBe('[From Bhini: email]');
    expect(v.people).toHaveLength(1);
    expect(v.people[0].name).toBe('[From Bhini: founder name]');
    expect(v.faqs).toHaveLength(4);
    expect(v.band.messages).toHaveLength(3);
    const p = await pub();
    expect(p.band.messages[0]).toBe('Handmade in small batches in Pune');
    expect(p.policies.shipping.title).toBe('Shipping & Returns');
    expect(p.reviews).toEqual({ count: 0, average: null, featured: [] });
  });

  it('W2 sections: plain-language validation, handles become links, empty hides, market words warn but save', async () => {
    const brand = {
      displayName: 'Bhini Naturals',
      email: 'not-an-email',
      phone: '+91 90000 00000',
      whatsapp: '919000000000',
      address: 'Synthetic lane 1\nPune 411045',
      mapUrl: 'https://maps.example.com/?q=test',
    };
    let r = await api().put('/website/brand').set(as(owner)).send(brand);
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('Email must look like');
    r = await api()
      .put('/website/brand')
      .set(as(owner))
      .send({ ...brand, email: 'hello@example.com', whatsapp: '90000 00000' });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('WhatsApp number: digits only');
    r = await api()
      .put('/website/brand')
      .set(as(owner))
      .send({ ...brand, email: 'hello@example.com' });
    expect(r.status).toBe(200);
    expect(body<{ warning: null }>(r).warning).toBeNull();

    r = await api().put('/website/social').set(as(owner)).send({
      instagram: '@bhini.test',
      facebook: 'bhinitest',
      googleReviews: '',
      youtube: '',
    });
    expect(r.status).toBe(200);
    const social = body<{ data: Record<string, string> }>(r).data;
    expect(social.instagram).toBe('https://instagram.com/bhini.test');
    expect(social.facebook).toBe('https://facebook.com/bhinitest');
    expect(social.googleReviews).toBe('');
    r = await api().put('/website/social').set(as(owner)).send({
      instagram: 'not a handle!',
      facebook: '',
      googleReviews: 'g.page/x',
      youtube: '',
    });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain(
      'Google reviews link must be a full link',
    );

    const msgs = (n: number, len = 10) =>
      Array.from({ length: n }, (_, i) => ({
        text: `${i}`.padEnd(len, 'x'),
        visible: true,
      }));
    expect(
      (
        await api()
          .put('/website/band')
          .set(as(owner))
          .send({ speed: 'fast', messages: msgs(9) })
      ).status,
    ).toBe(400);
    expect(
      (
        await api()
          .put('/website/band')
          .set(as(owner))
          .send({ speed: 'fast', messages: msgs(1, 81) })
      ).status,
    ).toBe(400);
    expect(
      (
        await api()
          .put('/website/band')
          .set(as(owner))
          .send({ speed: 'zoom', messages: msgs(1) })
      ).status,
    ).toBe(400);
    r = await api()
      .put('/website/band')
      .set(as(owner))
      .send({
        speed: 'fast',
        messages: [
          { text: 'Synthetic message one', visible: true },
          { text: 'Hidden message', visible: false },
          { text: 'See us at the farmers market', visible: true },
        ],
      });
    expect(r.status).toBe(200);
    expect(body<{ warning: string }>(r).warning).toContain(
      'Top band → messages 3',
    );

    r = await api().put('/website/story').set(as(owner)).send({
      title: 'Our Story',
      intro: 'Synthetic intro',
      story:
        'First paragraph with **bold**.\n\nSecond with [a link](https://example.com).',
      howWeMake: '',
    });
    expect(r.status).toBe(200);
    expect(
      (
        await api()
          .put('/website/founders-settings')
          .set(as(owner))
          .send({ heading: 'Meet the team' })
      ).status,
    ).toBe(200);
    expect(
      (
        await api()
          .put('/website/gallery-settings')
          .set(as(owner))
          .send({ onStory: true, onHome: true })
      ).status,
    ).toBe(200);
    expect(
      (
        await api()
          .put('/website/policies/nope')
          .set(as(owner))
          .send({ title: 'x', body: 'y' })
      ).status,
    ).toBe(404);
    r = await api().put('/website/policies/refund').set(as(owner)).send({
      title: 'Refund Policy',
      body: 'Synthetic refund text.',
      updatedOn: '2026-12-01',
    });
    expect(r.status).toBe(200);

    const p = await pub();
    expect(p.brand.email).toBe('hello@example.com');
    expect(p.social.googleReviews).toBe('');
    expect(p.band).toEqual({
      speed: 'fast',
      messages: ['Synthetic message one', 'See us at the farmers market'],
    });
    expect(p.story.story).toContain('**bold**');
    expect(p.founders.heading).toBe('Meet the team');
    expect(p.gallery.onHome).toBe(true);
    expect(p.policies.refund).toEqual({
      title: 'Refund Policy',
      body: 'Synthetic refund text.',
      updatedOn: '2026-12-01',
    });
    expect(p.policies.shipping.title).toBe('Shipping & Returns');
    // put the band back without the market words (the website rule)
    await api()
      .put('/website/band')
      .set(as(owner))
      .send({
        speed: 'normal',
        messages: [{ text: 'Synthetic message one', visible: true }],
      });
  });

  it('W3 pictures: JPG, PNG and WebP by their bytes; SVG, text and over 5 MB refused; long cache and ETag', async () => {
    const up = (buf: Buffer, name: string) =>
      api().post('/website/media').set(as(owner)).attach('file', buf, name);
    for (const [buf, name] of [
      [SVG, 'logo.svg'],
      [SVG, 'logo.png'],
      [Buffer.from('just text'), 'photo.jpg'],
    ] as const) {
      const r = await up(buf, name);
      expect(r.status).toBe(400);
      expect(JSON.stringify(r.body)).toContain('Only JPG, PNG or WebP');
    }
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    const rb = await up(big, 'big.png');
    expect(rb.status).toBe(400);
    expect(JSON.stringify(rb.body)).toContain('larger than 5 MB');
    expect((await api().post('/website/media').set(as(owner))).status).toBe(
      400,
    );

    for (const [buf, name, type] of [
      [PNG, 'a.png', 'image/png'],
      [JPEG, 'b.jpg', 'image/jpeg'],
      [WEBP, 'c.webp', 'image/webp'],
    ] as const) {
      const r = await up(buf, name);
      expect(r.status).toBe(201);
      const m = body<{ id: string; url: string }>(r);
      id[name] = m.id;
      const g = await api().get(m.url).buffer(true).parse(binary);
      expect(g.status).toBe(200);
      expect(g.headers['content-type']).toBe(type);
      expect(g.headers['cache-control']).toBe(
        'public, max-age=31536000, immutable',
      );
      expect(g.headers['cross-origin-resource-policy']).toBe('cross-origin');
      expect(Buffer.compare(g.body as Buffer, buf)).toBe(0);
      const again = await api().get(m.url).set('If-None-Match', g.headers.etag);
      expect(again.status).toBe(304);
    }
    const sizes = await prisma.mediaAsset.findMany({
      select: { mimeType: true, width: true, height: true },
    });
    for (const s of sizes) expect([s.width, s.height]).toEqual([1, 1]);
    // the same file twice is one picture
    expect(body<{ id: string }>(await up(PNG, 'again.png')).id).toBe(
      id['a.png'],
    );
    expect(
      (await api().get('/public/media/00000000-0000-4000-8000-000000000000'))
        .status,
    ).toBe(404);
  });

  it('W4 founders: up to 6, reorder, hide, photo, delete; the public read lists visible people in order', async () => {
    const person = (name: string, more: Record<string, unknown> = {}) => ({
      name,
      role: 'Co-founder',
      bio: 'Synthetic bio. '.repeat(20),
      quote: 'Synthetic quote',
      photoId: null,
      visible: true,
      ...more,
    });
    const first = body<{ people: Person[] }>(
      await api().get('/website').set(as(owner)),
    ).people[0];
    const made: string[] = [first.id];
    for (const n of [
      'Test Person B',
      'Test Person C',
      'Test Person D',
      'Test Person E',
      'Test Person F',
    ]) {
      const r = await api()
        .post('/website/founders')
        .set(as(owner))
        .send(person(n));
      expect(r.status).toBe(201);
      made.push(body<{ data: Person }>(r).data.id);
    }
    const seventh = await api()
      .post('/website/founders')
      .set(as(owner))
      .send(person('Test Person G'));
    expect(seventh.status).toBe(400);
    expect(JSON.stringify(seventh.body)).toContain('at most 6 people');
    expect(
      (await api().post('/website/founders').set(as(owner)).send(person('')))
        .status,
    ).toBe(400);

    const r = await api()
      .patch(`/website/founders/${made[1]}`)
      .set(as(owner))
      .send(person('Test Person B', { photoId: id['a.png'], role: 'Founder' }));
    expect(r.status).toBe(200);
    await api()
      .patch(`/website/founders/${made[2]}`)
      .set(as(owner))
      .send(person('Test Person C', { visible: false }));
    for (const x of made.slice(3))
      expect(
        (await api().delete(`/website/founders/${x}`).set(as(owner))).status,
      ).toBe(200);
    expect(
      (
        await api()
          .put('/website/founders/order')
          .set(as(owner))
          .send({ ids: [made[0]] })
      ).status,
    ).toBe(400);
    expect(
      (
        await api()
          .put('/website/founders/order')
          .set(as(owner))
          .send({ ids: [made[2], made[1], made[0]] })
      ).status,
    ).toBe(200);
    const p = await pub();
    expect(p.founders.people.map((x) => x.name)).toEqual([
      'Test Person B',
      '[From Bhini: founder name]',
    ]);
    expect(p.founders.people[0].photo).toEqual({
      id: id['a.png'],
      width: 1,
      height: 1,
    });
    expect(Object.keys(p.founders.people[0]).sort()).toEqual([
      'bio',
      'id',
      'morePhotos',
      'name',
      'photo',
      'quote',
      'role',
    ]);
  });

  it('W5 gallery: alt text required, 30 at most, reorder, hide, delete removes the picture', async () => {
    let r = await api()
      .post('/website/gallery')
      .set(as(owner))
      .field('caption', 'x')
      .attach('file', JPEG, 'g.jpg');
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('Alt text is required');
    const ids: string[] = [];
    for (const [buf, n] of [
      [JPEG, 'g1.jpg'],
      [WEBP, 'g2.webp'],
      [PNG, 'g3.png'],
    ] as const) {
      r = await api()
        .post('/website/gallery')
        .set(as(owner))
        .field('alt', `Synthetic pattern ${n}`)
        .field('caption', `Caption ${n}`)
        .attach('file', buf, n);
      expect(r.status).toBe(201);
      ids.push(body<{ data: { id: string } }>(r).data.id);
    }
    r = await api()
      .patch(`/website/gallery/${ids[1]}`)
      .set(as(owner))
      .send({ caption: 'Hidden one', alt: 'Synthetic hidden', visible: false });
    expect(r.status).toBe(200);
    expect(
      (
        await api()
          .patch(`/website/gallery/${ids[0]}`)
          .set(as(owner))
          .send({ caption: '', alt: ' ', visible: true })
      ).status,
    ).toBe(400);
    expect(
      (
        await api()
          .put('/website/gallery/order')
          .set(as(owner))
          .send({ ids: [ids[2], ids[1], ids[0]] })
      ).status,
    ).toBe(200);
    let p = await pub();
    expect(p.gallery.images.map((g) => g.alt)).toEqual([
      'Synthetic pattern g3.png',
      'Synthetic pattern g1.jpg',
    ]);
    const media = await prisma.galleryImage.findUnique({
      where: { id: ids[0] },
    });
    expect(
      (await api().delete(`/website/gallery/${ids[0]}`).set(as(owner))).status,
    ).toBe(200);
    expect(
      await prisma.mediaAsset.count({ where: { id: media!.mediaId } }),
    ).toBe(0);
    p = await pub();
    expect(p.gallery.images).toHaveLength(1);
    // a picture still used by a founder is kept
    expect(await prisma.mediaAsset.count({ where: { id: id['a.png'] } })).toBe(
      1,
    );
  });

  it('W6 reviews: stars 1–5, 600 characters, 6 featured at most, stats from visible reviews, product filter, no source in public', async () => {
    expect(
      (
        await api()
          .post('/website/reviews')
          .set(as(owner))
          .send(review({ stars: 6 }))
      ).status,
    ).toBe(400);
    expect(
      (
        await api()
          .post('/website/reviews')
          .set(as(owner))
          .send(review({ stars: 0 }))
      ).status,
    ).toBe(400);
    expect(
      (
        await api()
          .post('/website/reviews')
          .set(as(owner))
          .send(review({ text: 'x'.repeat(601) }))
      ).status,
    ).toBe(400);
    expect(
      (
        await api()
          .post('/website/reviews')
          .set(as(owner))
          .send(review({ source: 'Twitter' }))
      ).status,
    ).toBe(400);
    const made: string[] = [];
    const stars = [5, 4, 5, 3, 4, 5, 2];
    for (const [i, s] of stars.entries()) {
      const r = await api()
        .post('/website/reviews')
        .set(as(owner))
        .send(
          review({
            name: `Test ${i}`,
            stars: s,
            reviewedOn: `2026-11-${10 + i}`,
            featured: true,
            productId: i < 2 ? id.product : null,
            source: i === 0 ? 'Market' : 'Google',
          }),
        );
      if (i < 6) expect(r.status).toBe(201);
      else {
        expect(r.status).toBe(400);
        expect(JSON.stringify(r.body)).toContain('at most 6 featured');
      }
      if (r.status === 201)
        made.push(body<{ data: { id: string } }>(r).data.id);
    }
    const last = await api()
      .post('/website/reviews')
      .set(as(owner))
      .send(review({ name: 'Test 6', stars: 2, reviewedOn: '2026-11-16' }));
    made.push(body<{ data: { id: string } }>(last).data.id);
    // hide the 2-star one: stats come from visible reviews only
    await api()
      .patch(`/website/reviews/${made[6]}`)
      .set(as(owner))
      .send(
        review({
          name: 'Test 6',
          stars: 2,
          reviewedOn: '2026-11-16',
          visible: false,
        }),
      );
    const p = await pub();
    expect(p.reviews.count).toBe(6);
    expect(p.reviews.average).toBe(Math.round((26 / 6) * 10) / 10);
    expect(p.reviews.featured).toHaveLength(6);
    expect(p.reviews.featured[0].name).toBe('Test 5');
    expect(JSON.stringify(p)).not.toMatch(
      /"source"|"visible"|"featured":true|Market/,
    );
    const pr = body<{
      count: number;
      average: number;
      items: { product: string }[];
    }>(await api().get(`/public/reviews?productId=${id.product}`));
    expect(pr.count).toBe(2);
    expect(pr.average).toBe(4.5);
    expect(pr.items[0].product).toBe('Test T23 Soap 80 g');
    const all = body<{ count: number; items: unknown[]; page: number }>(
      await api().get('/public/reviews?page=1'),
    );
    expect(all.items).toHaveLength(6);
    expect(
      body<{ items: unknown[] }>(await api().get('/public/reviews?page=2'))
        .items,
    ).toHaveLength(0);
    const w = await api()
      .patch(`/website/reviews/${made[5]}`)
      .set(as(owner))
      .send(
        review({
          name: 'Test 5',
          text: 'Bought it at the market stall',
          featured: true,
        }),
      );
    expect(w.status).toBe(200);
    expect(body<{ warning: string }>(w).warning).toContain('farmers market');
    expect(
      (await api().delete(`/website/reviews/${made[6]}`).set(as(owner))).status,
    ).toBe(200);
    await api()
      .patch(`/website/reviews/${made[5]}`)
      .set(as(owner))
      .send(
        review({ name: 'Test 5', featured: true, reviewedOn: '2026-11-15' }),
      );
  });

  it('W7 reviews from Excel: template → 2 new + 1 problem → confirm → export → the export re-imported changes nothing', async () => {
    const t = await api()
      .get('/website/reviews/template')
      .set(as(owner))
      .buffer(true)
      .parse(binary);
    expect(t.status).toBe(200);
    expect(t.headers['content-type']).toContain(XLSX_TYPE);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(t.body as ArrayBuffer);
    const ws = wb.getWorksheet('Reviews')!;
    expect(ws.getCell('A1').value).toBe('Name *');
    ws.getRow(3).values = [
      'Excel A.',
      5,
      'Synthetic Excel review one',
      '2026-10-01',
      'TEST-T23-SOAP',
      'Instagram',
      'Yes',
      'No',
    ];
    ws.getRow(4).values = [
      'Excel B.',
      4,
      'Synthetic Excel review two',
      '01/10/2026',
      '',
      '',
      '',
      '',
    ];
    ws.getRow(5).values = [
      'Excel C.',
      9,
      'Bad stars',
      '2026-10-01',
      'NO-SUCH-SKU',
      'Direct',
      'Yes',
      'No',
    ];
    const file = Buffer.from(await wb.xlsx.writeBuffer());
    const run = async (
      buf: Buffer,
      confirm: boolean,
      name = 'reviews.xlsx',
    ) => {
      const r = await api()
        .post('/website/reviews/import')
        .set(as(owner))
        .field('confirm', String(confirm))
        .attach('file', buf, name);
      expect(r.status).toBe(201);
      return body<{
        summary: Record<string, number>;
        errors: { row: number; column: string }[];
      }>(r);
    };
    let res = await run(file, false);
    expect(res.summary).toMatchObject({
      rows: 3,
      new: 2,
      errors: 1,
      imported: 0,
    });
    expect(res.errors.map((e) => `${e.row} ${e.column}`).sort()).toEqual([
      '5 Product SKU',
      '5 Stars',
    ]);
    res = await run(file, true);
    expect(res.summary.imported).toBe(2);
    expect((await run(file, true)).summary).toMatchObject({
      new: 0,
      unchanged: 2,
      imported: 0,
    });
    const ex = await api()
      .get('/website/reviews/export')
      .set(as(owner))
      .buffer(true)
      .parse(binary);
    expect(ex.status).toBe(200);
    const total = await prisma.review.count();
    const back = await run(ex.body as Buffer, true, 'export.xlsx');
    expect(back.summary).toMatchObject({
      rows: total,
      new: 0,
      unchanged: total,
      errors: 0,
    });
    expect(await prisma.review.count()).toBe(total);
    const xa = await prisma.review.findFirst({ where: { name: 'Excel A.' } });
    expect(xa).toMatchObject({
      productId: id.product,
      source: 'Instagram',
      stars: 5,
      visible: true,
      featured: false,
    });
  });

  it('W8 FAQs: add, edit, hide, reorder, delete; the public read shows visible ones in order', async () => {
    const v = body<{ faqs: { id: string; question: string }[] }>(
      await api().get('/website').set(as(owner)),
    );
    const r = await api().post('/website/faqs').set(as(owner)).send({
      question: 'Synthetic question?',
      answer: 'Synthetic answer.',
      visible: true,
    });
    expect(r.status).toBe(201);
    const added = body<{ data: { id: string } }>(r).data.id;
    expect(
      (
        await api()
          .post('/website/faqs')
          .set(as(owner))
          .send({ question: '', answer: 'x', visible: true })
      ).status,
    ).toBe(400);
    await api()
      .patch(`/website/faqs/${v.faqs[3].id}`)
      .set(as(owner))
      .send({ question: v.faqs[3].question, answer: 'Hidden', visible: false });
    expect(
      (
        await api()
          .put('/website/faqs/order')
          .set(as(owner))
          .send({ ids: [added, ...v.faqs.map((f) => f.id)] })
      ).status,
    ).toBe(200);
    expect(
      (await api().delete(`/website/faqs/${v.faqs[2].id}`).set(as(owner)))
        .status,
    ).toBe(200);
    const p = await pub();
    expect(p.faqs.map((f) => f.q)).toEqual([
      'Synthetic question?',
      'Where do you deliver?',
      'How do I track my order?',
    ]);
  });

  it('W9 every change is in the activity log as Website → section; nothing logged for a refused change', async () => {
    const logs = await prisma.auditLog.findMany({
      where: { entityType: 'Website' },
    });
    expect(new Set(logs.map((l) => l.action))).toEqual(
      new Set(['website.update']),
    );
    expect(new Set(logs.map((l) => l.entityId))).toEqual(
      new Set([
        'brand',
        'social',
        'band',
        'story',
        'founders',
        'gallery',
        'policies',
        'reviews',
        'faqs',
      ]),
    );
    expect(logs.every((l) => l.actorId === id.owner)).toBe(true);
    const imported = logs.find((l) =>
      JSON.stringify(l.after).includes('2 reviews from reviews.xlsx'),
    );
    expect(imported).toBeDefined();
    const audit = body<{ items: { action: string }[]; total: number }>(
      await api().get('/audit-logs?entityType=Website').set(as(owner)),
    );
    expect(audit.total).toBe(logs.length);
  });
});
