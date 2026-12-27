import { promises as fs } from 'fs';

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
 * TASK-13 WP-B: market preparation — per product pre-ordered / sent / extra /
 * short (BRD 10.1, 10.4, 12.1.2). Gated by TASK13B_E2E=1 on a disposable
 * DATABASE_URL. Synthetic data only.
 */
const describeDatabase =
  process.env.TASK13B_E2E === '1' ? describe : describe.skip;

jest.setTimeout(180_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;

interface Totals {
  rows: {
    productId: string;
    preOrdered: number;
    sent: number;
    extra: number;
    short: number;
  }[];
  totals: { preOrdered: number; sent: number; extra: number; short: number };
}

describeDatabase('TASK-13 WP-B Market preparation (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  const id: Record<string, string> = {};
  const P: Record<string, string> = {};
  const L: Record<string, string> = {};

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  const note = (tag: string, label: string, expected: string, actual: string) =>
    log.push(`| ${tag} | ${label} | ${expected} | — | ${actual} |`);
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  async function preOrder(name: string, lines: [string, number][]) {
    const o = await api().post('/farmer-market/orders').set(as(staff)).send({
      marketDayId: id.day,
      orderType: 'PRE_ORDER',
      customerName: name,
    });
    expect(o.status).toBe(201);
    const orderId = body<{ id: string }>(o).id;
    for (const [k, quantity] of lines) {
      const i = await api()
        .post('/farmer-market/order-items')
        .set(as(staff))
        .send({ orderId, productId: P[k], quantity });
      expect(i.status).toBe(201);
    }
    return orderId;
  }
  const send = async (k: string, lot: string, quantitySent: number) =>
    expect(
      (
        await api().post('/farmer-market/market-stocks').set(as(owner)).send({
          marketDayId: id.day,
          productId: P[k],
          batchId: L[lot],
          quantitySent,
        })
      ).status,
    ).toBe(201);
  const totals = async (t = staff) =>
    api().get(`/farmer-market/market-days/${id.day}/product-totals`).set(as(t));
  const row = (t: Totals, k: string) =>
    t.rows.find((r) => r.productId === P[k]);

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 13B Owner',
        email: 'task13b-owner@example.com',
        password: await bcrypt.hash(password, 10),
        role: 'ADMIN',
      },
    });
    id.owner = o.id;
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
    owner = await login('task13b-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 13B Staff',
      email: 'task13b-staff@example.com',
      password,
    });
    staff = await login('task13b-staff@example.com');
    for (const [k, name] of [
      ['A', 'Test Oil'],
      ['B', 'Test Soap'],
      ['C', 'Test Balm'],
    ] as const) {
      const p = await api()
        .post('/products')
        .set(as(owner))
        .send({
          sku: `TEST-T13B-${k}`,
          productName: name,
          variantOrSize: '25g',
          sellingPrice: 100,
          packWeightValue: 25,
          packWeightUnit: 'G',
        });
      P[k] = body<{ id: string }>(p).id;
    }
    for (const [lot, k] of [
      ['A1', 'A'],
      ['A2', 'A'],
      ['B1', 'B'], // TASK-27: a pre-order needs stock behind it
      ['C1', 'C'],
    ] as const) {
      const b = await api()
        .post('/batches')
        .set(as(owner))
        .send({
          productId: P[k],
          batchNumber: `T13B-${lot}`,
          expiryDate: '2032-12-31',
          plannedQuantity: 20,
          batchOwnerId: id.owner,
        });
      L[lot] = body<{ id: string }>(b).id;
      await api().post('/inventory/stock-movements').set(as(owner)).send({
        batchId: L[lot],
        productId: P[k],
        movementType: 'IN',
        quantity: 20,
        note: 'opening stock (test)',
      });
    }
    const d = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: '2031-09-06', venue: 'Test Venue' });
    id.day = body<{ id: string }>(d).id;
  });

  afterAll(async () => {
    if (process.env.TASK13B_API_LOG) {
      await fs.writeFile(
        process.env.TASK13B_API_LOG,
        `# TASK-13 WP-B API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | check | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('B1 + B2 pre-orders (A 3, A 2, B 1) + walk-in A 1; sent A 8, C 2; a cancelled pre-order does not count', async () => {
    await preOrder('Test Pre One', [
      ['A', 3],
      ['B', 1],
    ]);
    await preOrder('Test Pre Two', [['A', 2]]);
    const cancelled = await preOrder('Test Pre Cancelled', [['A', 4]]);
    // No API cancels a market order yet; the status exists in the schema (test data only).
    await prisma.farmerMarketOrder.update({
      where: { id: cancelled },
      data: { status: 'CANCELLED' },
    });
    await send('A', 'A1', 5);
    await send('A', 'A2', 3);
    await send('C', 'C1', 2);
    expect(
      (
        await api()
          .patch(`/farmer-market/market-days/${id.day}/status`)
          .set(as(staff))
          .send({ status: 'LOCKED' })
      ).status,
    ).toBe(200);
    const w = await api()
      .post(`/farmer-market/market-days/${id.day}/walk-in`)
      .set(as(staff))
      .send({
        lines: [{ productId: P.A, batchId: L.A1, quantity: 1 }],
        payment: { status: 'PAID', mode: 'CASH' },
      });
    expect(w.status).toBe(201);

    const r = await totals();
    expect(r.status).toBe(200);
    const t = body<Totals>(r);
    const a = row(t, 'A')!;
    const b = row(t, 'B')!;
    const c = row(t, 'C')!;
    expect([a.preOrdered, a.sent, a.extra, a.short]).toEqual([5, 8, 3, 0]);
    expect([b.preOrdered, b.sent, b.extra, b.short]).toEqual([1, 0, 0, 1]);
    expect([c.preOrdered, c.sent, c.extra, c.short]).toEqual([0, 2, 2, 0]);
    expect(t.totals).toEqual({ preOrdered: 6, sent: 10, extra: 5, short: 1 });
    note(
      'B1',
      'A / B / C pre-ordered, sent, extra, short',
      'A 5/8/3/0 (walk-in not pre-ordered); B 1/0/0/1; C 0/2/2/0',
      [a, b, c]
        .map((x) => `${x.preOrdered}/${x.sent}/${x.extra}/${x.short}`)
        .join('; '),
    );
    note(
      'B2',
      'cancelled pre-order (A 4) left out; totals',
      'preOrdered 6, sent 10, extra 5, short 1',
      JSON.stringify(t.totals),
    );
  });

  it('B3 print views carry "Totals by product"; the CSV matches the API', async () => {
    const t = body<Totals>(await totals(owner));
    const sections: string[] = [];
    for (const kind of ['market-day', 'packing', 'day-close']) {
      const html = (
        await api().get(`/reports/print/${kind}/${id.day}`).set(as(owner))
      ).text;
      expect(html).toContain('Totals by product');
      const block = html.slice(html.indexOf('Totals by product'));
      // Total row: pre-ordered 6, sent 10, extra 5, short 1.
      expect(block).toMatch(/<th>6<\/th><th>10<\/th><th>5<\/th><th>1<\/th>/);
      sections.push(kind);
    }
    const csv = await api()
      .get(`/reports/export/market-day/${id.day}/product-totals/csv`)
      .set(as(owner));
    expect(csv.status).toBe(200);
    const lines = csv.text
      .trim()
      .split('\n')
      .map((l) => l.replace(/\r$/, '').replace(/"/g, ''));
    expect(lines[0]).toBe(
      'Product,Variant / Size,Pre-ordered,Sent,Extra,Short',
    );
    const cells = (name: string) =>
      lines
        .find((l) => l.startsWith(`${name},`))!
        .split(',')
        .slice(2)
        .map(Number);
    expect(cells('Test Oil')).toEqual([5, 8, 3, 0]);
    expect(cells('Total')).toEqual([
      t.totals.preOrdered,
      t.totals.sent,
      t.totals.extra,
      t.totals.short,
    ]);
    note(
      'B3',
      'print views with the section; CSV vs API',
      'market-day, packing, day-close; CSV rows = API',
      `${sections.join(', ')}; CSV ${lines.length - 1} rows incl. total, equal`,
    );
  });

  it('B4 Staff reads the totals and the prints; Staff gets 403 on the CSV', async () => {
    const r = await totals(staff);
    const prints = await Promise.all(
      ['market-day', 'packing', 'day-close'].map(
        async (k) =>
          (await api().get(`/reports/print/${k}/${id.day}`).set(as(staff)))
            .status,
      ),
    );
    const csv = await api()
      .get(`/reports/export/market-day/${id.day}/product-totals/csv`)
      .set(as(staff));
    expect([r.status, ...prints, csv.status]).toEqual([
      200, 200, 200, 200, 403,
    ]);
    note(
      'B4',
      'Staff: totals, 3 prints, product-totals CSV',
      '200, 200 200 200, 403',
      `${r.status}, ${prints.join(' ')}, ${csv.status}`,
    );
  });
});
