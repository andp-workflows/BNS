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
 * TASK-13 WP-C: BRD §15 Owner reports (daily summary, stock attention, sales by
 * product, customer history, all-sources orders). Gated by TASK13C_E2E=1 on a
 * disposable DATABASE_URL. Synthetic data only.
 */
const describeDatabase =
  process.env.TASK13C_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const DAY = 864e5;
const isoDay = (offset: number) =>
  new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const TODAY = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);

describeDatabase('TASK-13 WP-C Owner reports (e2e)', () => {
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
  async function product(k: string, name: string, price = 100) {
    const p = await api()
      .post('/products')
      .set(as(owner))
      .send({
        sku: `TEST-T13C-${k}`,
        productName: name,
        variantOrSize: '25g',
        sellingPrice: price,
        packWeightValue: 25,
        packWeightUnit: 'G',
      });
    expect(p.status).toBe(201);
    P[k] = body<{ id: string }>(p).id;
  }
  async function lot(k: string, pk: string, qty: number, expiry: string) {
    const b = await api()
      .post('/batches')
      .set(as(owner))
      .send({
        productId: P[pk],
        batchNumber: `T13C-${k}`,
        expiryDate: expiry,
        plannedQuantity: qty,
        batchOwnerId: id.owner,
      });
    L[k] = body<{ id: string }>(b).id;
    await api().post('/inventory/stock-movements').set(as(owner)).send({
      batchId: L[k],
      productId: P[pk],
      movementType: 'IN',
      quantity: qty,
      note: 'opening stock (test)',
    });
  }
  async function order(
    customer: string,
    type: 'DIRECT' | 'WEBSITE',
    qty: number,
  ) {
    const o = await api()
      .post('/orders')
      .set(as(staff))
      .send({
        customerId: id[customer],
        orderType: type,
        items: [{ productId: P.P, quantity: qty }],
      });
    expect(o.status).toBe(201);
    return body<{ id: string }>(o).id;
  }
  const status = (orderId: string, s: string, t = staff) =>
    api().patch(`/orders/${orderId}/status`).set(as(t)).send({ status: s });
  async function pack(orderId: string) {
    expect((await status(orderId, 'CONFIRMED')).status).toBe(200);
    const pk = await api().post('/packagings').set(as(staff)).send({ orderId });
    const pkId = body<{ id: string }>(pk).id;
    const r = await api()
      .patch(`/packagings/${pkId}/status`)
      .set(as(staff))
      .send({
        status: 'PACKED',
        lines: packLinesFrom(
          await api().get(`/packagings/${pkId}/batch-options`).set(as(staff)),
        ),
      });
    expect(r.status).toBe(200);
  }
  const owners = (path: string, q: Record<string, string> = {}) =>
    api().get(path).query(q).set(as(owner));

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 13C Owner',
        email: 'task13c-owner@example.com',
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
    owner = await login('task13c-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 13C Staff',
      email: 'task13c-staff@example.com',
      password,
    });
    staff = await login('task13c-staff@example.com');

    await product('P', 'Test Oil', 100);
    await product('Q', 'Test Soap', 90);
    await product('Z', 'Test Mist', 70); // active, never stocked → out of stock
    await lot('MAIN', 'P', 100, isoDay(400));
    await lot('SOON', 'Q', 20, isoDay(10));
    await lot('LOW', 'Q', 5, isoDay(300));
    await lot('OLD', 'Q', 4, isoDay(300));
    await prisma.batch.update({
      where: { id: L.OLD },
      data: { expiryDate: new Date(Date.now() - 5 * DAY) },
    });
    for (const k of ['C1', 'C2']) {
      const c = await api()
        .post('/customers')
        .set(as(owner))
        .send({
          customerName: `Test Customer ${k}`,
          phone: k === 'C2' ? '9000000132' : undefined,
        });
      id[k] = body<{ id: string }>(c).id;
    }

    // ---- the seeded day (today, IST) ----
    // DIRECT 2 × ₹100, paid 50 then raised to 80 (CASH); packed.
    id.direct = await order('C1', 'DIRECT', 2);
    const pay = await api()
      .post('/payments')
      .set(as(staff))
      .send({ orderId: id.direct, mode: 'CASH', amount: 50 });
    const raised = await api()
      .patch(`/payments/${body<{ id: string }>(pay).id}`)
      .set(as(staff))
      .send({ amount: 80, mode: 'CASH' });
    expect([raised.status, JSON.stringify(raised.body).slice(0, 200)]).toEqual([
      200,
      expect.any(String),
    ]);
    await pack(id.direct);
    // WEBSITE 1 × ₹100 paid UPI; packed, dispatched.
    id.web = await order('C1', 'WEBSITE', 1);
    await api()
      .post('/payments')
      .set(as(staff))
      .send({ orderId: id.web, mode: 'UPI', amount: 100 });
    await pack(id.web);
    const d = await api()
      .post('/dispatches')
      .set(as(staff))
      .send({ orderId: id.web });
    for (const s of ['READY', 'DISPATCHED'])
      expect(
        (
          await api()
            .patch(`/dispatches/${body<{ id: string }>(d).id}/status`)
            .set(as(staff))
            .send({ status: s })
        ).status,
      ).toBe(200);
    // DIRECT 1 cancelled before packing; DIRECT 1 packed then cancelled by the Owner.
    id.cancelled = await order('C1', 'DIRECT', 1);
    expect((await status(id.cancelled, 'CANCELLED')).status).toBe(200);
    id.cancelPacked = await order('C1', 'DIRECT', 1);
    await pack(id.cancelPacked);
    expect((await status(id.cancelPacked, 'CANCELLED', owner)).status).toBe(
      200,
    );

    // Market today: sent 10; walk-in PENDING 2 (₹200, C2), PAID 3 cash; gift 1; return 2; collect ₹50.
    const md = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: TODAY, venue: 'Test Venue' });
    id.day = body<{ id: string }>(md).id;
    await api().post('/farmer-market/market-stocks').set(as(owner)).send({
      marketDayId: id.day,
      productId: P.P,
      batchId: L.MAIN,
      quantitySent: 10,
    });
    await api()
      .patch(`/farmer-market/market-days/${id.day}/status`)
      .set(as(staff))
      .send({ status: 'LOCKED' });
    const walk = (qty: number, payment: object, extra: object = {}) =>
      api()
        .post(`/farmer-market/market-days/${id.day}/walk-in`)
        .set(as(staff))
        .send({
          lines: [{ productId: P.P, batchId: L.MAIN, quantity: qty }],
          payment,
          ...extra,
        });
    const pend = await walk(
      2,
      { status: 'PENDING', pendingAmount: 200 },
      { customerName: 'Test Customer C2', customerPhone: '9000000132' },
    );
    expect(pend.status).toBe(201);
    id.pendingSale = body<{ sales: { id: string }[] }>(pend).sales[0].id;
    expect((await walk(3, { status: 'PAID', mode: 'CASH' })).status).toBe(201);
    for (const [movementType, quantity] of [
      ['GIFT', 1],
      ['RETURNED', 2],
    ] as const)
      expect(
        (
          await api()
            .post('/farmer-market/market-movements')
            .set(as(staff))
            .send({
              marketDayId: id.day,
              productId: P.P,
              batchId: L.MAIN,
              movementType,
              quantity,
            })
        ).status,
      ).toBe(201);
    expect(
      (
        await api()
          .patch(`/sales/${id.pendingSale}/payment`)
          .set(as(staff))
          .send({ amountReceived: 50, mode: 'CASH' })
      ).status,
    ).toBe(200);

    // A pre-order on a later market day (all-sources CSV).
    const md2 = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: isoDay(7), venue: 'Test Venue' });
    const pre = await api()
      .post('/farmer-market/orders')
      .set(as(staff))
      .send({
        marketDayId: body<{ id: string }>(md2).id,
        orderType: 'PRE_ORDER',
        customerName: 'Test Pre Customer',
      });
    await api()
      .post('/farmer-market/order-items')
      .set(as(staff))
      .send({
        orderId: body<{ id: string }>(pre).id,
        productId: P.Q,
        quantity: 2,
      });
  });

  afterAll(async () => {
    if (process.env.TASK13C_API_LOG) {
      await fs.writeFile(
        process.env.TASK13C_API_LOG,
        `# TASK-13 WP-C API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | check | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('C1 Staff 403 on every new report route; Owner 200', async () => {
    const routes = [
      `/reports/daily-summary?date=${TODAY}`,
      `/reports/export/daily-summary/csv?date=${TODAY}`,
      `/reports/print/daily-summary?date=${TODAY}`,
      '/reports/stock-attention',
      '/reports/export/stock-attention/csv',
      '/reports/sales-by-product',
      '/reports/export/sales-by-product/csv',
      '/reports/customer-history',
      '/reports/export/customer-history/csv',
      '/reports/export/orders-all-sources/csv',
    ];
    const staffCodes: number[] = [];
    const ownerCodes: number[] = [];
    for (const r of routes) {
      staffCodes.push((await api().get(r).set(as(staff))).status);
      ownerCodes.push((await api().get(r).set(as(owner))).status);
    }
    expect(staffCodes.every((c) => c === 403)).toBe(true);
    expect(ownerCodes.every((c) => c === 200)).toBe(true);
    const bad = (await owners('/reports/daily-summary', { date: '19-11-2026' }))
      .status;
    expect(bad).toBe(400);
    note(
      'C1',
      `Staff / Owner on ${routes.length} new routes; bad date`,
      'all 403 / all 200; 400',
      `${[...new Set(staffCodes)].join(',')} / ${[...new Set(ownerCodes)].join(',')}; ${bad}`,
    );
  });

  it('C2 daily summary on the seeded day = the actions; another day is zero', async () => {
    const s = body<{
      orders: {
        created: Record<'DIRECT' | 'WEBSITE', { count: number; value: number }>;
        packed: { count: number; units: number };
        dispatched: number;
        delivered: number;
        cancelled: number;
      };
      collected: {
        byMode: Record<string, { orders: number; market: number }>;
        ordersTotal: number;
        marketTotal: number;
      };
      markets: {
        soldUnits: number;
        pendingCreated: number;
        pendingNow: number;
        gift: number;
        returned: number;
        unaccountedLines: number;
      }[];
      stock: { outForOrders: number; packedIntoStock: number };
      openDuesNow: number;
    }>(await owners('/reports/daily-summary', { date: TODAY }));
    const dues = body<{ totalDue: number }>(await owners('/payments/dues'));
    expect(s.orders.created).toEqual({
      DIRECT: { count: 3, value: 400 },
      WEBSITE: { count: 1, value: 100 },
    });
    expect(s.orders.packed).toEqual({ count: 3, units: 4 });
    expect([
      s.orders.dispatched,
      s.orders.delivered,
      s.orders.cancelled,
    ]).toEqual([1, 0, 2]);
    expect(s.collected.byMode.CASH).toEqual({ orders: 80, market: 350 });
    expect(s.collected.byMode.UPI).toEqual({ orders: 100, market: 0 });
    expect([s.collected.ordersTotal, s.collected.marketTotal]).toEqual([
      180, 350,
    ]);
    expect(s.markets).toHaveLength(1);
    const m = s.markets[0];
    expect([
      m.soldUnits,
      m.pendingCreated,
      m.pendingNow,
      m.gift,
      m.returned,
      m.unaccountedLines,
    ]).toEqual([5, 200, 150, 1, 2, 1]);
    expect(s.stock.outForOrders).toBe(4);
    expect(s.openDuesNow).toBe(dues.totalDue);
    expect(s.openDuesNow).toBe(270); // DIRECT 200 − 80 + market 200 − 50
    note(
      'C2',
      'orders created / packed / dispatched-delivered-cancelled',
      'DIRECT 3 ₹400, WEBSITE 1 ₹100 / 3 orders 4 units / 1-0-2',
      `${JSON.stringify(s.orders.created)} / ${s.orders.packed.count} orders ${s.orders.packed.units} units / ${s.orders.dispatched}-${s.orders.delivered}-${s.orders.cancelled}`,
    );
    note(
      'C2',
      'collected CASH / UPI (orders, market)',
      'CASH 80 + 350; UPI 100 + 0',
      `CASH ${s.collected.byMode.CASH.orders} + ${s.collected.byMode.CASH.market}; UPI ${s.collected.byMode.UPI.orders} + ${s.collected.byMode.UPI.market}`,
    );
    note(
      'C2',
      'market: sold / pending created / pending now / gift / returned / unaccounted lines',
      '5 / 200 / 150 / 1 / 2 / 1',
      `${m.soldUnits} / ${m.pendingCreated} / ${m.pendingNow} / ${m.gift} / ${m.returned} / ${m.unaccountedLines}`,
    );
    note(
      'C2',
      'out for orders; open dues now vs /payments/dues',
      '4; 270 = API',
      `${s.stock.outForOrders}; ${s.openDuesNow} = ${dues.totalDue}`,
    );

    const other = body<typeof s>(
      await owners('/reports/daily-summary', { date: '2020-01-01' }),
    );
    expect(other.orders.created).toEqual({
      DIRECT: { count: 0, value: 0 },
      WEBSITE: { count: 0, value: 0 },
    });
    expect([
      other.orders.packed.count,
      other.collected.ordersTotal,
      other.collected.marketTotal,
      other.markets.length,
      other.stock.outForOrders,
    ]).toEqual([0, 0, 0, 0, 0]);
    note('C2', 'another day (2020-01-01)', 'all zero', 'all zero');

    const csv = (
      await owners('/reports/export/daily-summary/csv', { date: TODAY })
    ).text;
    expect(csv).toContain('Collected,CASH market,350');
    const html = (await owners('/reports/print/daily-summary', { date: TODAY }))
      .text;
    expect(html).toContain('Daily Business Summary');
  });

  it('C3 stock attention lists exactly the seeded expired, expiring, low and out-of-stock items', async () => {
    const s = body<{
      lowThreshold: number;
      expired: { batchNumber: string }[];
      expiringSoon: { batchNumber: string }[];
      low: { batchNumber: string }[];
      outOfStock: { productId: string }[];
    }>(await owners('/reports/stock-attention'));
    const nums = (x: { batchNumber: string }[]) =>
      x.map((b) => b.batchNumber).sort();
    expect(nums(s.expired)).toEqual(['T13C-OLD']);
    expect(nums(s.expiringSoon)).toEqual(['T13C-SOON']);
    expect(nums(s.low)).toEqual(['T13C-LOW']);
    expect(s.outOfStock.map((p) => p.productId)).toEqual([P.Z]);
    expect(s.lowThreshold).toBe(10);
    note(
      'C3',
      'expired / expiring 30d / low (≤10) / out of stock',
      'OLD / SOON / LOW / Test Mist',
      `${nums(s.expired).join()} / ${nums(s.expiringSoon).join()} / ${nums(s.low).join()} / ${s.outOfStock.length} product`,
    );
  });

  it('C4 sales by product: packing sales + market sales; the cancelled order is left out', async () => {
    const s = body<{
      rows: {
        productId: string;
        direct: number;
        website: number;
        market: number;
        marketPending: number;
        gift: number;
        orderValue: number;
      }[];
    }>(await owners('/reports/sales-by-product'));
    const p = s.rows.find((r) => r.productId === P.P)!;
    const packSales = await prisma.sale.aggregate({
      where: {
        productId: P.P,
        orderId: { not: null },
        order: { status: { not: 'CANCELLED' } },
      },
      _sum: { quantity: true },
    });
    expect([
      p.direct,
      p.website,
      p.market,
      p.marketPending,
      p.gift,
      p.orderValue,
    ]).toEqual([2, 1, 5, 2, 1, 300]);
    expect(p.direct + p.website).toBe(Number(packSales._sum.quantity));
    note(
      'C4',
      'Test Oil direct / website / market (pending) / gift / order value',
      '2 / 1 / 5 (2) / 1 / 300 (cancelled packed order excluded)',
      `${p.direct} / ${p.website} / ${p.market} (${p.marketPending}) / ${p.gift} / ${p.orderValue}`,
    );
  });

  it('C5 customer history: due equals /payments/dues per customer', async () => {
    const h = body<{
      rows: {
        customerId: string;
        due: number;
        marketDue: number;
        orders: number;
        phone: string | null;
      }[];
    }>(await owners('/reports/customer-history'));
    const dues = body<{
      customerTotals: { customerId: string | null; due: number }[];
    }>(await owners('/payments/dues'));
    for (const c of dues.customerTotals.filter((x) => x.customerId)) {
      expect(h.rows.find((r) => r.customerId === c.customerId)?.due).toBe(
        c.due,
      );
    }
    const c1 = h.rows.find((r) => r.customerId === id.C1)!;
    const c2 = h.rows.find((r) => r.customerId === id.C2)!;
    expect([c1.orders, c1.due, c2.marketDue, c2.phone]).toEqual([
      2,
      120,
      150,
      '9000000132',
    ]);
    note(
      'C5',
      'C1 orders (not cancelled) / due; C2 market due; = /payments/dues',
      '2 / 120; 150; equal',
      `${c1.orders} / ${c1.due}; ${c2.marketDue}; equal for ${dues.customerTotals.filter((x) => x.customerId).length} customers`,
    );
  });

  it('C6 all-sources CSV has DIRECT, WEBSITE and MARKET_PRE_ORDER rows', async () => {
    const csv = (await owners('/reports/export/orders-all-sources/csv')).text;
    const lines = csv
      .trim()
      .split('\n')
      .map((l) => l.replace(/\r$/, '').replace(/"/g, ''));
    expect(lines[0]).toBe(
      'Source,Order ID,Date,Market Venue,Customer,Phone,Product,Variant / Size,Quantity,Status',
    );
    const by = (src: string) =>
      lines.filter((l) => l.startsWith(`${src},`)).length;
    expect([by('DIRECT'), by('WEBSITE'), by('MARKET_PRE_ORDER')]).toEqual([
      3, 1, 1,
    ]);
    expect(lines.find((l) => l.startsWith('MARKET_PRE_ORDER,'))).toContain(
      'Test Venue',
    );
    note(
      'C6',
      'rows by Source',
      'DIRECT 3, WEBSITE 1, MARKET_PRE_ORDER 1',
      `DIRECT ${by('DIRECT')}, WEBSITE ${by('WEBSITE')}, MARKET_PRE_ORDER ${by('MARKET_PRE_ORDER')}`,
    );
  });
});
