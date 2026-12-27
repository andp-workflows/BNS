/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return -- answers of the API are read as plain JSON here */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from '../app.module';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';

/**
 * TASK-30 §1b: hero, moving products, titles, trust boxes and footer, Google and sharing, story pictures, more
 * founder photos, product photos, ingredients and how to use. Gated by TASK30_E2E=1 on a disposable
 * DATABASE_URL (all migrations applied). Synthetic data only.
 */
const describeDatabase =
  process.env.TASK30_E2E === '1' ? describe : describe.skip;

jest.setTimeout(300_000);

type Res = request.Response;
type Json = Record<string, any>;
const body = <T = Json>(r: Res) => (r.body as { data: T }).data;
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
/** Different bytes each time: a PNG with n extra bytes at the end. */
const png = (n: number) => Buffer.concat([PNG, Buffer.alloc(n, 1)]);

describeDatabase('TASK-30 every website text and picture (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let soap: string;

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  const login = async (email: string) =>
    body<{ accessToken: string }>(
      await api().post('/auth/login').send({ email, password }),
    ).accessToken;
  const pub = async () => body(await api().get('/public/site-content'));
  const view = async () =>
    body(await api().get('/website').set(as(owner)).expect(200));
  const put = (path: string, v: object) =>
    api().put(`/website/${path}`).set(as(owner)).send(v);
  const upload = async (n: number) =>
    body<{ id: string }>(
      await api()
        .post('/website/media')
        .set(as(owner))
        .attach('file', png(n), 'a.png')
        .expect(201),
    ).id;
  const addPhoto = (file: Buffer, alt?: string, name = 'p.png') => {
    const r = api()
      .post(`/website/products/${soap}/photos`)
      .set(as(owner))
      .attach('file', file, name);
    return alt === undefined ? r : r.field('alt', alt);
  };

  beforeAll(async () => {
    await prisma.user.create({
      data: {
        fullName: 'Task 30 Owner',
        email: 'task30-owner@example.com',
        password: await bcrypt.hash(password, 10),
        role: 'ADMIN',
      },
    });
    soap = (
      await prisma.product.create({
        data: {
          sku: 'TEST-T30-SOAP',
          normalizedKey: 'test t30 soap|80 g',
          productName: 'Test T30 Soap',
          variantOrSize: '80 g',
          sellingPrice: 150,
          approvalStatus: 'APPROVED',
          isWebsiteAvailable: true,
        },
      })
    ).id;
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
    owner = await login('task30-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 30 Staff',
      email: 'task30-staff@example.com',
      password,
    });
    staff = await login('task30-staff@example.com');
  });

  afterAll(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('C1 Staff get 403 on every new route; without a login 401', async () => {
    const some = '00000000-0000-4000-8000-000000000000';
    for (const [m, path] of [
      ['put', '/website/hero'],
      ['put', '/website/carousel'],
      ['put', '/website/headings'],
      ['put', '/website/footer'],
      ['put', '/website/seo'],
      ['get', `/website/products/${some}/photos`],
      ['post', `/website/products/${some}/photos`],
      ['put', `/website/products/${some}/photos/order`],
      ['patch', `/website/product-photos/${some}`],
      ['delete', `/website/product-photos/${some}`],
    ] as const) {
      expect((await api()[m](path).set(as(staff)).send({})).status).toBe(403);
      expect((await api()[m](path).send({})).status).toBe(401);
    }
  });

  it('C2 the defaults fill a website nobody has edited; the hero, titles and footer save and show', async () => {
    let p = await pub();
    expect(p.hero.headline).toBe('Small-batch care,\nmade fresh in Pune.');
    expect(p.carousel).toMatchObject({ enabled: true, pick: 'auto' });
    expect(p.footer.trust).toHaveLength(4);
    expect(p.seo.image).toBeNull();

    const v = await view();
    let r = await put('hero', { ...v.hero, headline: ' ' });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('headline cannot be empty');
    for (const link1 of ['javascript:alert(1)', '//evil.example', 'shop'])
      expect((await put('hero', { ...v.hero, link1 })).status).toBe(400);
    r = await put('hero', {
      ...v.hero,
      headline: 'Synthetic line one\nline two',
      button1: 'Look around',
      link1: '/shop?cat=soaps',
      label: '',
    });
    expect(r.status).toBe(200);
    expect(
      (await put('headings', { ...v.headings, fresh: 'New today' })).status,
    ).toBe(200);
    const trust = v.footer.trust.map((t: Json, i: number) =>
      i === 3 ? { title: '', text: '' } : t,
    );
    expect(
      (await put('footer', { trust, note: 'Synthetic note' })).status,
    ).toBe(200);
    expect(
      (await put('footer', { trust: trust.slice(1), note: '' })).status,
    ).toBe(400);
    p = await pub();
    expect(p.hero).toMatchObject({
      headline: 'Synthetic line one\nline two',
      link1: '/shop?cat=soaps',
      label: '',
    });
    expect(p.headings.fresh).toBe('New today');
    expect(p.footer.note).toBe('Synthetic note');

    r = await put('hero', { ...v.hero, text: 'Find us at the market' });
    expect(body<{ warning: string }>(r).warning).toContain('Hero');
    await put('hero', v.hero);
  });

  it('C3 a save without the new fields (an older screen) keeps them; the band can be switched off', async () => {
    const v = await view();
    const old = { ...v.brand };
    await put('brand', { ...v.brand, email: '', tagline: 'Synthetic tagline' });
    delete old.tagline;
    expect((await put('brand', { ...old, email: '' })).status).toBe(200);
    expect((await pub()).brand.tagline).toBe('Synthetic tagline');

    await put('band', { ...v.band, enabled: false });
    expect((await pub()).band.messages).toEqual([]);
    const back = { ...v.band };
    delete back.enabled;
    await put('band', back);
    expect((await pub()).band.messages).toEqual([]); // still off
    await put('band', { ...v.band, enabled: true });
    expect((await pub()).band.messages.length).toBeGreaterThan(0);
  });

  it('C4 moving products: title, choice, speed; at most 20 picks', async () => {
    const v = (await view()).carousel;
    expect((await put('carousel', { ...v, pick: 'random' })).status).toBe(400);
    expect((await put('carousel', { ...v, productIds: ['x'] })).status).toBe(
      400,
    );
    expect(
      (
        await put('carousel', {
          ...v,
          productIds: Array.from({ length: 21 }, () => soap),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await put('carousel', {
          ...v,
          title: 'Picked',
          pick: 'featured',
          productIds: [soap],
          speed: 'fast',
        })
      ).status,
    ).toBe(200);
    expect((await pub()).carousel).toMatchObject({
      title: 'Picked',
      pick: 'featured',
      productIds: [soap],
      speed: 'fast',
    });
    await put('carousel', v);
  });

  it('C5 pictures of the hero, the story and for sharing: words needed, must exist, at most 5; removed when nothing uses them', async () => {
    const v = await view();
    const [a, b] = [await upload(1), await upload(2)];
    const pic = (id: string, alt = 'Synthetic picture') => ({
      id,
      alt,
      caption: '',
    });
    expect(
      (await put('hero', { ...v.hero, images: [pic(a, ' ')] })).status,
    ).toBe(400);
    expect(
      (
        await put('hero', {
          ...v.hero,
          images: [pic('00000000-0000-4000-8000-000000000000')],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await put('hero', {
          ...v.hero,
          images: Array.from({ length: 6 }, () => pic(a)),
        })
      ).status,
    ).toBe(400);
    expect(
      (await put('hero', { ...v.hero, images: [pic(a), pic(b)] })).status,
    ).toBe(200);
    expect(
      (await put('story', { ...v.story, pictures: [pic(a)] })).status,
    ).toBe(200);
    expect((await put('seo', { ...v.seo, image: pic(b) })).status).toBe(200);
    let p = await pub();
    expect(p.hero.images.map((x: Json) => x.id)).toEqual([a, b]);
    expect(p.seo.image.id).toBe(b);

    const there = async (id: string) =>
      (await api().get(`/public/media/${id}`)).status;
    await put('hero', { ...v.hero, images: [] });
    expect([await there(a), await there(b)]).toEqual([200, 200]); // story and sharing still use them
    await put('story', { ...v.story, pictures: [] });
    await put('seo', { ...v.seo, image: null });
    expect([await there(a), await there(b)]).toEqual([404, 404]);
    p = await pub();
    expect(p.seo.image).toBeNull();
  });

  it('C6 product photos: type, size and words checked; first is the main one; order, limit, delete', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
    expect((await addPhoto(svg, 'x', 'x.png')).status).toBe(400);
    expect((await addPhoto(png(5 * 1024 * 1024), 'too big')).status).toBe(400);
    expect((await addPhoto(png(10))).status).toBe(400);
    expect(
      (
        await api()
          .post('/website/products/00000000-0000-4000-8000-000000000000/photos')
          .set(as(owner))
          .field('alt', 'x')
          .attach('file', png(10), 'p.png')
      ).status,
    ).toBe(404);
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await addPhoto(png(20 + i), `Synthetic photo ${i + 1}`);
      expect(r.status).toBe(201);
      ids.push(body<{ data: { id: string } }>(r).data.id);
    }
    expect((await addPhoto(png(20), 'again')).status).toBe(400);
    expect((await addPhoto(png(40), 'seventh')).status).toBe(400);

    const path = `/website/products/${soap}/photos`;
    const order = [ids[2], ...ids.filter((x) => x !== ids[2])];
    expect(
      (await put(`products/${soap}/photos/order`, { ids: ids.slice(1) }))
        .status,
    ).toBe(400);
    const now = body<Json[]>(
      await put(`products/${soap}/photos/order`, { ids: order }),
    );
    expect(now.map((x) => x.id)).toEqual(order);
    let shown = (await pub()).productPhotos[soap];
    expect(shown[0].alt).toBe('Synthetic photo 3');
    expect(shown).toHaveLength(6);
    expect(
      (
        await api()
          .patch(`/website/product-photos/${ids[2]}`)
          .set(as(owner))
          .send({ alt: 'New words' })
      ).status,
    ).toBe(200);
    shown = (await pub()).productPhotos[soap];
    expect(shown[0].alt).toBe('New words');
    for (const id of ids)
      expect(
        (await api().delete(`/website/product-photos/${id}`).set(as(owner)))
          .status,
      ).toBe(200);
    expect(body<Json[]>(await api().get(path).set(as(owner)))).toEqual([]);
    expect((await pub()).productPhotos[soap]).toBeUndefined();
    expect((await api().get(`/public/media/${shown[0].id}`)).status).toBe(404);
  });

  it('C7 more photos of a person: at most 3, shown, removed with the person', async () => {
    const more = [await upload(51), await upload(52)];
    const person = {
      name: 'Synthetic Person',
      role: 'Founder',
      bio: 'Synthetic bio',
      quote: '',
      photoId: null,
      visible: true,
    };
    const post = (v: object) =>
      api().post('/website/founders').set(as(owner)).send(v);
    expect(
      (
        await post({
          ...person,
          morePhotoIds: [...more, more[0], more[1]],
        })
      ).status,
    ).toBe(400);
    const r = await post({ ...person, morePhotoIds: more });
    expect(r.status).toBe(201);
    const id = body<{ data: { id: string } }>(r).data.id;
    const mine = (await pub()).founders.people.find((x: Json) => x.id === id);
    expect(mine.morePhotos).toEqual(more);
    // An older screen that does not send them keeps them.
    await api().patch(`/website/founders/${id}`).set(as(owner)).send(person);
    expect(
      (await view()).people.find((x: Json) => x.id === id).morePhotoIds,
    ).toEqual(more);
    await api().delete(`/website/founders/${id}`).set(as(owner)).expect(200);
    expect((await api().get(`/public/media/${more[0]}`)).status).toBe(404);
  });

  it('C8 ingredients and how to use are saved on the product and can be emptied', async () => {
    const patch = (v: object) =>
      api().patch(`/products/${soap}`).set(as(owner)).send(v);
    expect(
      body(await patch({ ingredients: 'Synthetic oil', howToUse: 'Lather' })),
    ).toMatchObject({ ingredients: 'Synthetic oil', howToUse: 'Lather' });
    expect(body(await patch({ ingredients: '' })).ingredients).toBe('');
    expect((await patch({ howToUse: 'x'.repeat(2001) })).status).toBe(400);
    expect(
      (await api().patch(`/products/${soap}`).set(as(staff)).send({})).status,
    ).toBe(403);
  });

  it('C9 every change is in the activity log under its area', async () => {
    const logs = await prisma.auditLog.findMany({
      where: { entityType: 'Website' },
    });
    const areas = new Set(logs.map((l) => l.entityId));
    for (const a of [
      'hero',
      'carousel',
      'headings',
      'footer',
      'seo',
      'story',
      'band',
      'brand',
      'founders',
      'product-photos',
    ])
      expect(areas).toContain(a);
  });
});
