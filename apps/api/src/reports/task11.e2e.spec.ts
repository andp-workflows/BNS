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
import { packLinesFrom } from '../packaging/pack-lines.testing';

/**
 * TASK-11 Dashboard / Reports (BRD v1.2 §10.1, §10.12, §10.13). Gated by
 * TASK11_E2E=1 on a disposable DATABASE_URL. Synthetic data only.
 */
const describeDatabase =
  process.env.TASK11_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const DAY = 864e5;
const isoDay = (offset: number) =>
  new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const csvRows = (t: string) => t.trim().split('\n').slice(1).filter(Boolean);

describeDatabase('TASK-11 Dashboard / Reports (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  const id: Record<string, string> = {};

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  const note = (tag: string, label: string, expected: string, actual: string) =>
    log.push(`| ${tag} | ${label} | ${expected} | — | ${actual} |`);
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }

  // Reports data + export routes (Owner only) and the three print routes (Staff too).
  const dataRoutes = () => [
    '/reports/products',
    '/reports/stock',
    '/reports/inventory-movements',
    '/reports/orders',
    '/reports/payments',
    '/reports/pending-payments',
    '/reports/invoices',
    '/reports/sales',
    '/reports/farmer-market',
    '/reports/special-stock-movements',
    '/reports/employee-activity',
    '/reports/website-orders',
    '/reports/incentive-summary',
    '/reports/incentive-summary?groupBy=employee',
    '/reports/export/incentive-summary/csv',
    '/reports/export/products/csv',
    `/reports/export/day-close/${id.day}/csv`,
    '/reports/export/stock/csv',
    '/reports/export/inventory-movements/csv',
    '/reports/export/invoices/csv',
    '/reports/export/dispatch/csv',
    '/reports/export/orders/csv',
    '/reports/export/payments/csv',
    '/reports/export/sales/csv',
    '/reports/export/special-stock-movements/csv',
    '/reports/export/employee-activity/csv',
    `/reports/export/market-day/${id.day}/csv`,
    '/reports/export/products/excel',
    '/reports/export/stock/excel',
    '/reports/export/inventory-movements/excel',
    '/reports/export/orders/excel',
    '/reports/export/payments/excel',
    '/reports/export/sales/excel',
  ];
  const printRoutes = () => [
    `/reports/print/market-day/${id.day}`,
    `/reports/print/packing/${id.day}`,
    `/reports/print/day-close/${id.day}`,
  ];

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 11 Owner',
        email: 'task11-owner@example.com',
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
    owner = await login('task11-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 11 Staff',
      email: 'task11-staff@example.com',
      password,
    });
    staff = await login('task11-staff@example.com');

    // Fixed scenario
    const p = await api().post('/products').set(as(owner)).send({
      sku: 'TEST-T11-SOAP-100G',
      productName: 'Test Soap',
      variantOrSize: '100g',
      sellingPrice: 100,
      packWeightValue: 100,
      packWeightUnit: 'G',
    });
    id.soap = body<{ id: string }>(p).id;
    for (const [k, num, expiry, qty] of [
      ['lot', 'T11-LOT', isoDay(400), 40],
      ['expired', 'T11-EXP', isoDay(-5), 3],
      ['soon1', 'T11-SOON-1', isoDay(10), 2],
      ['soon2', 'T11-SOON-2', isoDay(20), 2],
    ] as const) {
      const b = await api().post('/batches').set(as(owner)).send({
        productId: id.soap,
        batchNumber: num,
        expiryDate: expiry,
        plannedQuantity: qty,
        batchOwnerId: id.owner,
      });
      id[k] = body<{ id: string }>(b).id;
      await api().post('/inventory/stock-movements').set(as(owner)).send({
        batchId: id[k],
        productId: id.soap,
        movementType: 'IN',
        quantity: qty,
        note: 'opening stock (test)',
      });
    }
    const c = await api()
      .post('/customers')
      .set(as(owner))
      .send({ customerName: 'Test Dashboard Customer' });
    id.customer = body<{ id: string }>(c).id;
    // Order dues 1000 (10 × 100, unpaid); dispatch: 1 PENDING, 1 READY
    const ord = await api()
      .post('/orders')
      .set(as(staff))
      .send({
        customerId: id.customer,
        orderType: 'DIRECT',
        items: [{ productId: id.soap, quantity: 10 }],
      });
    id.order = body<{ id: string }>(ord).id;
    for (let i = 0; i < 2; i++) {
      const o2 = await api()
        .post('/orders')
        .set(as(staff))
        .send({
          customerId: id.customer,
          orderType: 'DIRECT',
          items: [{ productId: id.soap, quantity: 1 }],
        });
      const oid = body<{ id: string }>(o2).id;
      await api()
        .post('/payments')
        .set(as(staff))
        .send({ orderId: oid, mode: 'CASH', amount: 100 });
      await api()
        .patch(`/orders/${oid}/status`)
        .set(as(staff))
        .send({ status: 'CONFIRMED' });
      const pk = await api()
        .post('/packagings')
        .set(as(staff))
        .send({ orderId: oid });
      await api()
        .patch(`/packagings/${body<{ id: string }>(pk).id}/status`)
        .set(as(staff))
        .send({
          status: 'PACKED',
          lines: packLinesFrom(
            await api()
              .get(`/packagings/${body<{ id: string }>(pk).id}/batch-options`)
              .set(as(staff)),
          ),
        });
      const d = await api()
        .post('/dispatches')
        .set(as(staff))
        .send({ orderId: oid });
      if (i === 1)
        await api()
          .patch(`/dispatches/${body<{ id: string }>(d).id}/status`)
          .set(as(staff))
          .send({ status: 'READY' });
    }
    // A closed market: sent 10, sold 4 (walk-in pending 400), gift 1 → 5 unaccounted; Owner closes with a note
    const day = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: isoDay(-2), venue: 'Test Venue' });
    id.day = body<{ id: string }>(day).id;
    await api().post('/farmer-market/market-stocks').set(as(staff)).send({
      marketDayId: id.day,
      productId: id.soap,
      batchId: id.lot,
      quantitySent: 10,
    });
    await api()
      .patch(`/farmer-market/market-days/${id.day}/status`)
      .set(as(staff))
      .send({ status: 'LOCKED' });
    const w = await api()
      .post(`/farmer-market/market-days/${id.day}/walk-in`)
      .set(as(staff))
      .send({
        customerName: 'Test Walk-in',
        lines: [{ productId: id.soap, batchId: id.lot, quantity: 4 }],
        payment: { status: 'PENDING' },
      });
    expect(w.status).toBe(201);
    await api().post('/farmer-market/market-movements').set(as(staff)).send({
      marketDayId: id.day,
      productId: id.soap,
      batchId: id.lot,
      movementType: 'GIFT',
      quantity: 1,
    });
    const close = await api()
      .patch(`/farmer-market/market-days/${id.day}/status`)
      .set(as(owner))
      .send({ status: 'CLOSED', note: '5 left unrecorded (test)' });
    expect(close.status).toBe(200);
  });

  afterAll(async () => {
    if (process.env.TASK11_API_LOG) {
      await fs.writeFile(
        process.env.TASK11_API_LOG,
        `# TASK-11 API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | check | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('E1 Staff 403 on reports data/exports, 200 on the 3 prints; Owner 200 everywhere', async () => {
    const staffNot403: string[] = [];
    const ownerNot200: string[] = [];
    for (const path of dataRoutes()) {
      if ((await api().get(path).set(as(staff))).status !== 403)
        staffNot403.push(path);
      if ((await api().get(path).set(as(owner))).status !== 200)
        ownerNot200.push(path);
    }
    const printStaff: number[] = [];
    for (const path of printRoutes()) {
      printStaff.push((await api().get(path).set(as(staff))).status);
      if ((await api().get(path).set(as(owner))).status !== 200)
        ownerNot200.push(path);
    }
    expect(staffNot403).toEqual([]);
    expect(printStaff).toEqual([200, 200, 200]);
    expect(ownerNot200).toEqual([]);
    note(
      'E1',
      `Staff on ${dataRoutes().length} reports data/export routes`,
      'all 403',
      staffNot403.length ? `not 403: ${staffNot403.join(', ')}` : 'all 403',
    );
    note(
      'E1',
      'Staff on print market-day / packing / day-close',
      '200 200 200',
      printStaff.join(' '),
    );
    note(
      'E1',
      `Owner on all ${dataRoutes().length + 3} routes`,
      'all 200',
      ownerNot200.length ? `not 200: ${ownerNot200.join(', ')}` : 'all 200',
    );
  });

  it('E2 every Staff page still loads its data', async () => {
    const pages: [string, string[]][] = [
      [
        'Dashboard (Staff home)',
        ['/users/me', '/batches', '/farmer-market/market-days', '/dispatches'],
      ],
      ['Products', ['/products']],
      [
        'Batches + batch card',
        [
          '/batches',
          '/bulk-batches',
          `/batches/${id.lot}/card`,
          `/raw-material-references?batchId=${id.lot}`,
          '/raw-material-references/materials',
        ],
      ],
      ['Stock', ['/batches', '/products']],
      ['Stock movements', ['/inventory/stock-movements']],
      [
        'Orders',
        [
          '/orders?page=1&pageSize=25',
          '/customers?pageSize=200',
          `/orders/availability?productIds=${id.soap}`,
        ],
      ],
      ['Customers', ['/customers']],
      [
        'Market events',
        [
          '/farmer-market/market-days',
          `/farmer-market/market-days/${id.day}/orders`,
          `/farmer-market/market-days/${id.day}/stock-lines`,
        ],
      ],
      [
        'Payments + Dues',
        [
          '/payments',
          '/orders',
          '/payments/dues',
          '/payments/dues/export/csv',
          `/sales/pending-payments?marketDayId=${id.day}`,
        ],
      ],
      ['Invoices', ['/invoices', '/orders']],
      ['Packaging', ['/packagings', '/orders']],
      ['Dispatch', ['/dispatches', '/orders']],
    ];
    for (const [page, paths] of pages) {
      const failed: string[] = [];
      for (const path of paths)
        if ((await api().get(path).set(as(staff))).status !== 200)
          failed.push(path);
      note(
        'E2',
        `Staff · ${page}`,
        '200',
        failed.length
          ? `FAILED ${failed.join(', ')}`
          : `200 (${paths.length} calls)`,
      );
      expect([page, failed]).toEqual([page, []]);
    }
  });

  it('E3 dashboard figures equal their source endpoints (fixed scenario)', async () => {
    const dues = body<{
      totalDue: number;
      rows: { type: string; marketDayId?: string; due: number }[];
    }>(await api().get('/payments/dues').set(as(owner)));
    expect(dues.totalDue).toBe(1400); // order 1000 + market walk-in 400
    const batches = body<{ expiryDate: string; currentQuantity: string }[]>(
      await api().get('/batches').set(as(owner)),
    );
    const now = Date.now();
    const t = (b: { expiryDate: string }) => new Date(b.expiryDate).getTime();
    const expired = batches.filter((b) => t(b) < now).length;
    const soon = batches.filter(
      (b) => t(b) >= now && t(b) <= now + 30 * DAY,
    ).length;
    expect([expired, soon]).toEqual([1, 2]);
    const dispatches = body<{ status: string }[]>(
      await api().get('/dispatches').set(as(owner)),
    );
    const dc = (s: string) => dispatches.filter((d) => d.status === s).length;
    expect([
      dc('PENDING'),
      dc('READY'),
      dc('DISPATCHED'),
      dc('DELIVERED'),
    ]).toEqual([1, 1, 0, 0]);
    const lines = body<
      {
        sent: number;
        sold: number;
        gift: number;
        returned: number;
        unaccounted: boolean;
      }[]
    >(
      await api()
        .get(`/farmer-market/market-days/${id.day}/stock-lines`)
        .set(as(owner)),
    );
    const s = (k: 'sent' | 'sold' | 'gift' | 'returned') =>
      lines.reduce((n, l) => n + l[k], 0);
    expect([
      s('sent'),
      s('sold'),
      s('gift'),
      s('returned'),
      lines.filter((l) => l.unaccounted).length,
    ]).toEqual([10, 4, 1, 0, 1]);
    const marketDue = body<{ totalDue: number }>(
      await api()
        .get('/payments/dues')
        .query({ marketDayId: id.day })
        .set(as(owner)),
    ).totalDue;
    expect(marketDue).toBe(400);
    const audit = body<{
      items: {
        action: string;
        after: { status?: string; unaccounted?: unknown } | null;
      }[];
    }>(
      await api()
        .get('/audit-logs')
        .query({ entityType: 'MarketDay', entityId: id.day })
        .set(as(owner)),
    ).items;
    expect(
      audit.some(
        (a) =>
          a.action === 'market-day.status' &&
          a.after?.status === 'CLOSED' &&
          a.after?.unaccounted,
      ),
    ).toBe(true);
    note(
      'E3',
      'dues total / expired / expiring 30d',
      '1400 / 1 / 2',
      `${dues.totalDue} / ${expired} / ${soon}`,
    );
    note(
      'E3',
      'dispatch pending / ready / dispatched / delivered',
      '1 / 1 / 0 / 0',
      `${dc('PENDING')} / ${dc('READY')} / ${dc('DISPATCHED')} / ${dc('DELIVERED')}`,
    );
    note(
      'E3',
      'latest closed market: sent / sold / gift / returned / unaccounted lines / pending ₹; closed-with-unaccounted flag',
      '10 / 4 / 1 / 0 / 1 / 400; yes',
      `${s('sent')} / ${s('sold')} / ${s('gift')} / ${s('returned')} / ${lines.filter((l) => l.unaccounted).length} / ${marketDue}; yes`,
    );
  });

  it('E4 the 3 new CSVs match their API views', async () => {
    const special = body<{ quantity: string }[]>(
      await api().get('/reports/special-stock-movements').set(as(owner)),
    );
    const sCsv = csvRows(
      (
        await api()
          .get('/reports/export/special-stock-movements/csv')
          .set(as(owner))
      ).text,
    );
    const sHead = (
      await api()
        .get('/reports/export/special-stock-movements/csv')
        .set(as(owner))
    ).text
      .split('\n')[0]
      .split(',');
    const sQty = sCsv.reduce(
      (n, l) => n + Number(l.split(',')[sHead.indexOf('Quantity')]),
      0,
    );
    expect([sCsv.length, sQty]).toEqual([
      special.length,
      special.reduce((n, m) => n + Number(m.quantity), 0),
    ]);
    expect(sHead).toContain('Counts Against Lot');

    const activity = body<unknown[]>(
      await api().get('/reports/employee-activity').set(as(owner)),
    );
    const aCsv = csvRows(
      (await api().get('/reports/export/employee-activity/csv').set(as(owner)))
        .text,
    );
    expect(aCsv.length).toBe(activity.length);

    const orders = body<{ items: { quantity: string }[] }[]>(
      await api()
        .get(`/farmer-market/market-days/${id.day}/orders`)
        .set(as(owner)),
    );
    const mText = (
      await api().get(`/reports/export/market-day/${id.day}/csv`).set(as(owner))
    ).text;
    const mHead = mText.split('\n')[0].split(',');
    const mRows = csvRows(mText).map((l) => l.split(','));
    const customerRows = mRows.filter((r) => r[0] === 'Customer');
    const totalRows = mRows.filter((r) => r[0] === 'Product total');
    const orderedItems = orders.reduce((n, o) => n + o.items.length, 0);
    const orderedQty = orders.reduce(
      (n, o) => n + o.items.reduce((q, i) => q + Number(i.quantity), 0),
      0,
    );
    expect(customerRows.length).toBe(orderedItems);
    expect(
      totalRows.map((r) => [
        Number(r[mHead.indexOf('Quantity')]),
        Number(r[mHead.indexOf('Sent')]),
      ]),
    ).toEqual([[orderedQty, 10]]);
    note(
      'E4',
      'special-stock-movements CSV rows / qty vs view',
      `${special.length} / ${special.reduce((n, m) => n + Number(m.quantity), 0)}`,
      `${sCsv.length} / ${sQty}`,
    );
    note(
      'E4',
      'employee-activity CSV rows vs view',
      String(activity.length),
      String(aCsv.length),
    );
    note(
      'E4',
      'market-day CSV customer lines / product total (ordered, sent)',
      `${orderedItems} / (${orderedQty}, 10)`,
      `${customerRows.length} / (${totalRows[0][mHead.indexOf('Quantity')]}, ${totalRows[0][mHead.indexOf('Sent')]})`,
    );
  });

  it('E5 every BRD 10.12 item has a working export (Owner)', async () => {
    const items: [string, string][] = [
      ['Products', '/reports/export/products/csv'],
      ['Stock / batch stock', '/reports/export/stock/csv'],
      ['Inventory movements', '/reports/export/inventory-movements/csv'],
      ['Orders', '/reports/export/orders/csv'],
      ['Website orders', '/reports/export/orders/csv?source=WEBSITE'],
      ['Payments', '/reports/export/payments/csv'],
      ['Pending payments (dues)', '/payments/dues/export/csv'],
      ['Invoices', '/reports/export/invoices/csv'],
      ['Sales', '/reports/export/sales/csv'],
      ['Dispatch', '/reports/export/dispatch/csv'],
      [
        'Gift / sample / damage / return',
        '/reports/export/special-stock-movements/csv',
      ],
      ['Employee activity (rows)', '/reports/export/employee-activity/csv'],
      [
        'Employee activity (summary)',
        '/reports/export/incentive-summary/csv?groupBy=employee',
      ],
      ['Market day sheet', `/reports/export/market-day/${id.day}/csv`],
      ['Day-close', `/reports/export/day-close/${id.day}/csv`],
    ];
    for (const [label, path] of items) {
      const r = await api().get(path).set(as(owner));
      const type = String(r.headers['content-type'] ?? '');
      note('E5', label, '200 text/csv', `${r.status} ${type.split(';')[0]}`);
      expect([label, r.status, type.startsWith('text/csv')]).toEqual([
        label,
        200,
        true,
      ]);
    }
  });
});
