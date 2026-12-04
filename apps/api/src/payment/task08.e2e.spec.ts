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
 * TASK-08 Payments & pending dues e2e (BRD v1.2 §10.8). Gated by TASK08_E2E=1 on a
 * disposable DATABASE_URL. Synthetic data only. TASK08_API_LOG gets every status.
 */
const describeDatabase =
  process.env.TASK08_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => {
  const m = (r.body as { message?: unknown }).message;
  return typeof m === 'string' ? m : JSON.stringify(m ?? '');
};
interface OrderBody {
  id: string;
  paymentStatus: string;
  due: number;
  total: number;
  collected: number;
}
interface Dues {
  rows: {
    type: string;
    id: string;
    customerId: string | null;
    due: number;
    status: string;
  }[];
  customerTotals: { customerId: string | null; due: number }[];
  totalDue: number;
}

describeDatabase('TASK-08 Payments & dues (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let ownerId: string;
  let productId: string;
  let lotId: string;
  let dayId: string;
  const C: Record<string, string> = {};

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  async function call(
    id: string,
    label: string,
    expected: number | string,
    req: request.Test,
  ) {
    const res = await req;
    log.push(
      `| ${id} | ${label} | ${expected} | ${res.status} | ${res.status >= 400 ? message(res).slice(0, 150).replace(/\|/g, '/') : ''} |`,
    );
    return res;
  }
  const note = (id: string, label: string, expected: string, actual: string) =>
    log.push(`| ${id} | ${label} | ${expected} | — | ${actual} |`);
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  /** Order of 2 × ₹500 = ₹1000. */
  async function newOrder(
    customerId = C.main,
    orderType: 'DIRECT' | 'WEBSITE' = 'DIRECT',
  ) {
    const r = await api()
      .post('/orders')
      .set(as(staff))
      .send({ customerId, orderType, items: [{ productId, quantity: 2 }] });
    expect(r.status).toBe(201);
    return body<OrderBody>(r).id;
  }
  const getOrder = async (id: string) =>
    body<OrderBody>(await api().get(`/orders/${id}`).set(as(staff)));
  const pay = (orderId: string, amount: number, mode = 'CASH', t = staff) =>
    api().post('/payments').set(as(t)).send({ orderId, mode, amount });
  const setPaid = (
    paymentId: string,
    amount: number,
    t = staff,
    mode = 'CASH',
  ) => api().patch(`/payments/${paymentId}`).set(as(t)).send({ amount, mode });
  const collect = (saleId: string, amountReceived: number) =>
    api()
      .patch(`/sales/${saleId}/payment`)
      .set(as(staff))
      .send({ amountReceived, mode: 'CASH' });
  const dues = async (q: Record<string, string> = {}) =>
    body<Dues>(await api().get('/payments/dues').query(q).set(as(staff)));
  async function walkIn(
    pendingAmount: number,
    customer?: { name: string; phone: string },
  ) {
    const r = await api()
      .post(`/farmer-market/market-days/${dayId}/walk-in`)
      .set(as(staff))
      .send({
        ...(customer
          ? { customerName: customer.name, customerPhone: customer.phone }
          : {}),
        lines: [{ productId, batchId: lotId, quantity: 1 }],
        payment: { status: 'PENDING', pendingAmount },
      });
    expect(r.status).toBe(201);
    return body<{ sales: { id: string }[] }>(r).sales[0].id;
  }
  async function packReady(orderId: string) {
    expect(
      (
        await api()
          .patch(`/orders/${orderId}/status`)
          .set(as(staff))
          .send({ status: 'CONFIRMED' })
      ).status,
    ).toBe(200);
    const pk = await api().post('/packagings').set(as(staff)).send({ orderId });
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
    const d = await api().post('/dispatches').set(as(staff)).send({ orderId });
    const id = body<{ id: string }>(d).id;
    await api()
      .patch(`/dispatches/${id}/status`)
      .set(as(staff))
      .send({ status: 'READY' });
    return id;
  }

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 08 Owner',
        email: 'task08-owner@example.com',
        password: await bcrypt.hash(password, 10),
        role: 'ADMIN',
      },
    });
    ownerId = o.id;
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
    owner = await login('task08-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 08 Staff',
      email: 'task08-staff@example.com',
      password,
    });
    staff = await login('task08-staff@example.com');

    const p = await api().post('/products').set(as(owner)).send({
      sku: 'TEST-T08-OIL-50G',
      productName: 'Test Oil',
      variantOrSize: '50g',
      sellingPrice: 500,
      packWeightValue: 50,
      packWeightUnit: 'G',
    });
    productId = body<{ id: string }>(p).id;
    const b = await api().post('/batches').set(as(owner)).send({
      productId,
      batchNumber: 'T08-LOT',
      expiryDate: '2032-12-31',
      plannedQuantity: 40,
      batchOwnerId: ownerId,
    });
    lotId = body<{ id: string }>(b).id;
    await api().post('/inventory/stock-movements').set(as(owner)).send({
      batchId: lotId,
      productId,
      movementType: 'IN',
      quantity: 40,
      note: 'opening stock (test)',
    });

    for (const [k, phone] of [
      ['main', undefined],
      ['x', '9000000081'],
      ['web', undefined],
    ] as const) {
      const r = await api()
        .post('/customers')
        .set(as(owner))
        .send({ customerName: `Test Dues ${k}`, ...(phone ? { phone } : {}) });
      C[k] = body<{ id: string }>(r).id;
    }
    const d = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: '2031-06-01', venue: 'Test Venue' });
    dayId = body<{ id: string }>(d).id;
    await api().post('/farmer-market/market-stocks').set(as(staff)).send({
      marketDayId: dayId,
      productId,
      batchId: lotId,
      quantitySent: 20,
    });
    await api()
      .patch(`/farmer-market/market-days/${dayId}/status`)
      .set(as(staff))
      .send({ status: 'LOCKED' });
  });

  afterAll(async () => {
    if (process.env.TASK08_API_LOG) {
      await fs.writeFile(
        process.env.TASK08_API_LOG,
        `# TASK-08 API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | METHOD path | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('E1 order 1000, no payment → UNPAID, due 1000', async () => {
    const o = await getOrder(await newOrder());
    expect([o.paymentStatus, o.total, o.due]).toEqual(['UNPAID', 1000, 1000]);
    note(
      'E1',
      'order 2×500, no payment',
      'UNPAID / due 1000',
      `${o.paymentStatus} / due ${o.due}`,
    );
  });

  it('E2 payment CASH 1000 → PAID, due 0', async () => {
    const id = await newOrder();
    expect(
      (await call('E2', 'POST /payments CASH 1000', 201, pay(id, 1000))).status,
    ).toBe(201);
    const o = await getOrder(id);
    expect([o.paymentStatus, o.due]).toEqual(['PAID', 0]);
    note(
      'E2',
      'after CASH 1000',
      'PAID / due 0',
      `${o.paymentStatus} / due ${o.due}`,
    );
  });

  let partialPaymentId = '';
  it('E3 400 → PARTIAL due 600; update to 1000 → PAID; history 2 entries', async () => {
    const id = await newOrder();
    const p = await call('E3', 'POST /payments CASH 400', 201, pay(id, 400));
    partialPaymentId = body<{ id: string }>(p).id;
    let o = await getOrder(id);
    expect([o.paymentStatus, o.due]).toEqual(['PARTIAL', 600]);
    expect(
      (
        await call(
          'E3',
          'PATCH /payments/:id amount 1000',
          200,
          setPaid(partialPaymentId, 1000),
        )
      ).status,
    ).toBe(200);
    o = await getOrder(id);
    expect([o.paymentStatus, o.due]).toEqual(['PAID', 0]);
    const h = await call(
      'E3',
      'GET /payments/:id/history',
      200,
      api().get(`/payments/${partialPaymentId}/history`).set(as(staff)),
    );
    const entries = body<
      {
        action: string;
        before: { amount: number } | null;
        after: { amount: number };
      }[]
    >(h);
    expect(
      entries.map((e) => `${e.before?.amount ?? '∅'}→${e.after.amount}`),
    ).toEqual(['∅→400', '400→1000']);
    note(
      'E3',
      'status / history',
      'PARTIAL 600 → PAID; 2 entries',
      `PAID; ${entries.map((e) => `${e.before?.amount ?? '∅'}→${e.after.amount}`).join(', ')}`,
    );
  });

  it('E4 overpay 1200 → 400; PENDING with 50 → 400; cancelled order → 400', async () => {
    const id = await newOrder();
    expect(
      (
        await call(
          'E4',
          'POST /payments 1200 on 1000 order',
          400,
          pay(id, 1200),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await call(
          'E4',
          'POST /payments PENDING 50',
          400,
          pay(id, 50, 'PENDING'),
        )
      ).status,
    ).toBe(400);
    const c = await newOrder();
    await api()
      .patch(`/orders/${c}/status`)
      .set(as(staff))
      .send({ status: 'CANCELLED' });
    expect(
      (await call('E4', 'POST /payments on CANCELLED order', 400, pay(c, 100)))
        .status,
    ).toBe(400);
  });

  it('E5 Staff lowers 1000→400 → 403; Owner → ok + audit', async () => {
    expect(
      (
        await call(
          'E5',
          'PATCH 1000→400 (staff)',
          403,
          setPaid(partialPaymentId, 400, staff),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await call(
          'E5',
          'PATCH 1000→400 (owner)',
          200,
          setPaid(partialPaymentId, 400, owner),
        )
      ).status,
    ).toBe(200);
    const h = body<
      {
        actor: { role: string };
        before: { amount: number };
        after: { amount: number };
      }[]
    >(await api().get(`/payments/${partialPaymentId}/history`).set(as(owner)));
    const last = h[h.length - 1];
    expect([last.before.amount, last.after.amount, last.actor.role]).toEqual([
      1000,
      400,
      'ADMIN',
    ]);
    note(
      'E5',
      'audit of the correction',
      '1000→400 by Owner',
      `${last.before.amount}→${last.after.amount} by ${last.actor.role}`,
    );
  });

  it('E6 retry: same PATCH {amount:1000} twice → 1000, no change', async () => {
    const id = await newOrder();
    const p = body<{ id: string }>(await pay(id, 300));
    await call('E6', 'PATCH amount 1000 (1st)', 200, setPaid(p.id, 1000));
    const again = await call(
      'E6',
      'PATCH amount 1000 (retry)',
      200,
      setPaid(p.id, 1000),
    );
    expect(Number(body<{ amount: string }>(again).amount)).toBe(1000);
    const h = body<unknown[]>(
      await api().get(`/payments/${p.id}/history`).set(as(staff)),
    );
    expect(h).toHaveLength(2);
    note(
      'E6',
      'amount / history after retry',
      '1000 / 2 entries (retry adds none)',
      `${Number(body<{ amount: string }>(again).amount)} / ${h.length}`,
    );
  });

  it('E7 market pending 500 → collect 200 → 300 → collect 300 → PAID; 1 more → 400', async () => {
    const saleId = await walkIn(500);
    expect(
      (await call('E7', 'collect 200 of 500', 200, collect(saleId, 200)))
        .status,
    ).toBe(200);
    let row = (await dues({ source: 'MARKET' })).rows.find(
      (r) => r.id === saleId,
    );
    expect([row?.due, row?.status]).toEqual([300, 'PARTIAL']);
    expect(
      (await call('E7', 'collect 300 of 300', 200, collect(saleId, 300)))
        .status,
    ).toBe(200);
    expect(
      (await prisma.sale.findUniqueOrThrow({ where: { id: saleId } }))
        .paymentStatus,
    ).toBe('PAID');
    row = (await dues({ source: 'MARKET' })).rows.find((r) => r.id === saleId);
    expect(row).toBeUndefined();
    const extra = await call('E7', 'collect 1 more', 400, collect(saleId, 1));
    expect(extra.status).toBe(400);
    expect(message(extra)).toBe('Amount exceeds pending or already cleared');
  });

  it('E8 two parallel collections of 300 on pending 500 → one 200, one 400; due 200', async () => {
    const saleId = await walkIn(500);
    const [a, b] = await Promise.all([
      collect(saleId, 300),
      collect(saleId, 300),
    ]);
    const statuses = [a.status, b.status].sort();
    log.push(
      `| E8 | 2 × parallel collect 300 on 500 | 200 + 400 | ${statuses.join(' + ')} | ${message(statuses[0] === a.status ? b : a)} |`,
    );
    expect(statuses).toEqual([200, 400]);
    const sale = await prisma.sale.findUniqueOrThrow({
      where: { id: saleId },
      include: { paymentTransactions: true },
    });
    expect([
      Number(sale.pendingAmount),
      sale.paymentTransactions.length,
    ]).toEqual([200, 1]);
    note(
      'E8',
      'pending / transactions after race',
      '200 / 1',
      `${Number(sale.pendingAmount)} / ${sale.paymentTransactions.length}`,
    );
  });

  it('E9 POST /sales with orderId + pending → 400; legacy order-linked pending sale is NOT in dues', async () => {
    const id = await newOrder(C.main);
    const r = await call(
      'E9',
      'POST /sales DIRECT orderId PENDING 400',
      400,
      api().post('/sales').set(as(owner)).send({
        source: 'DIRECT',
        orderId: id,
        productId,
        quantity: 1,
        paymentStatus: 'PENDING',
        pendingAmount: 400,
      }),
    );
    expect(message(r)).toBe("Record order dues through the order's payment");
    const legacy = await prisma.sale.create({
      data: {
        source: 'DIRECT',
        orderId: id,
        productId,
        quantity: 1,
        paymentStatus: 'PENDING',
        pendingAmount: 777,
      },
    });
    const all = await dues();
    expect(all.rows.some((x) => x.id === legacy.id)).toBe(false);
    expect(all.rows.find((x) => x.id === id)?.due).toBe(1000); // the order counts once, by its Payment
    note(
      'E9',
      'legacy order-linked pending sale 777 in dues?',
      'no (order due 1000 only)',
      `${all.rows.some((x) => x.id === legacy.id) ? 'yes' : 'no'} (order due ${all.rows.find((x) => x.id === id)?.due})`,
    );
  });

  it('E10 order due 600 + market due 300 + historical UNKNOWN 999 → 900 everywhere', async () => {
    const id = await newOrder(C.x);
    await pay(id, 400);
    const saleId = await walkIn(500, {
      name: 'Test Dues x',
      phone: '9000000081',
    });
    await collect(saleId, 200);
    const imp = await prisma.historicalImport.create({
      data: {
        sourceFile: 'synthetic-t08.xlsx',
        sourceSha256: `synthetic-t08-${Date.now()}`,
        marketName: 'Synthetic',
        marketDate: new Date('2025-01-01'),
        status: 'COMMITTED',
        rowCount: 1,
      },
    });
    await prisma.historicalOrder.create({
      data: {
        importId: imp.id,
        customerId: C.x,
        sourceRef: 'synthetic-t08.xlsx!R1',
        marketName: 'Synthetic',
        marketDate: new Date('2025-01-01'),
        totalAmount: 999,
        paymentMode: 'UNKNOWN',
        paymentStatus: 'UNKNOWN',
        totalMismatch: false,
      },
    });

    const profile = body<{
      summary: { liveDues: number; historicalPaymentNotRecorded: number };
    }>(await api().get(`/customers/${C.x}/profile`).set(as(owner))).summary;
    const view = await dues({ customerId: C.x });
    const list = body<{ items: { id: string; liveDues: number }[] }>(
      await api().get('/customers').query({ q: 'Test Dues x' }).set(as(staff)),
    ).items.find((c) => c.id === C.x);
    const report = body<{ customerId: string | null; due: number }[]>(
      await api().get('/reports/pending-payments').set(as(owner)),
    );
    const reportX = report
      .filter((r) => r.customerId === C.x)
      .reduce((s, r) => s + r.due, 0);
    const reportAll = report.reduce((s, r) => s + r.due, 0);
    const all = await dues();
    expect([profile.liveDues, view.totalDue, list?.liveDues, reportX]).toEqual([
      900, 900, 900, 900,
    ]);
    expect(profile.historicalPaymentNotRecorded).toBe(999);
    expect(Math.round(reportAll * 100) / 100).toBe(all.totalDue);
    note(
      'E10',
      'customer X: profile / dues view / customers list / report (dashboard source)',
      '900 / 900 / 900 / 900',
      `${profile.liveDues} / ${view.totalDue} / ${list?.liveDues} / ${reportX}; historical UNKNOWN ${profile.historicalPaymentNotRecorded} excluded`,
    );
  });

  it('E11 WEBSITE PARTIAL → dispatch 409; PAID → ok; DIRECT PARTIAL → ok', async () => {
    const w = await newOrder(C.web, 'WEBSITE');
    const p = body<{ id: string }>(await pay(w, 400));
    const d = await packReady(w);
    expect(
      (
        await call(
          'E11',
          'dispatch WEBSITE PARTIAL',
          409,
          api()
            .patch(`/dispatches/${d}/status`)
            .set(as(staff))
            .send({ status: 'DISPATCHED' }),
        )
      ).status,
    ).toBe(409);
    await setPaid(p.id, 1000);
    expect(
      (
        await call(
          'E11',
          'dispatch WEBSITE PAID',
          200,
          api()
            .patch(`/dispatches/${d}/status`)
            .set(as(staff))
            .send({ status: 'DISPATCHED' }),
        )
      ).status,
    ).toBe(200);
    const direct = await newOrder(C.web, 'DIRECT');
    await pay(direct, 400);
    const dd = await packReady(direct);
    expect(
      (
        await call(
          'E11',
          'dispatch DIRECT PARTIAL',
          200,
          api()
            .patch(`/dispatches/${dd}/status`)
            .set(as(staff))
            .send({ status: 'DISPATCHED' }),
        )
      ).status,
    ).toBe(200);
  });

  it('E12 dues CSV with filters: rows and total match the API', async () => {
    const queries: Record<string, string>[] = [
      { source: 'MARKET' },
      { customerId: C.x },
      { status: 'PARTIAL' },
    ];
    for (const q of queries) {
      const api1 = await dues(q);
      const csv = await call(
        'E12',
        `GET /payments/dues/export/csv?${new URLSearchParams(q).toString().replace(/=[0-9a-f-]{36}/, '=<id>')}`,
        200,
        api().get('/payments/dues/export/csv').query(q).set(as(staff)),
      );
      const lines = csv.text.trim().split('\n');
      const dueCol = lines[0].split(',').indexOf('Due');
      const total =
        Math.round(
          lines.slice(1).reduce((s, l) => s + Number(l.split(',')[dueCol]), 0) *
            100,
        ) / 100;
      expect([lines.length - 1, total]).toEqual([
        api1.rows.length,
        api1.totalDue,
      ]);
      note(
        'E12',
        `CSV vs API (${Object.keys(q)[0]})`,
        `${api1.rows.length} rows / ₹${api1.totalDue}`,
        `${lines.length - 1} rows / ₹${total}`,
      );
    }
  });
});
