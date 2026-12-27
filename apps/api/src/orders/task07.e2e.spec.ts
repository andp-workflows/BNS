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
 * TASK-07 Orders e2e (BRD v1.2 §10.6 + §10.7 default). Gated by TASK07_E2E=1 on a
 * disposable DATABASE_URL. Synthetic data only. TASK07_API_LOG gets every status.
 */
const describeDatabase =
  process.env.TASK07_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => {
  const m = (r.body as { message?: unknown }).message;
  return typeof m === 'string' ? m : JSON.stringify(m ?? '');
};
interface OrderBody {
  id: string;
  status: string;
  paymentStatus: string;
  invoiceStatus: string;
  dispatchStatus: string;
  items: { unitPrice: string; quantity: string }[];
}

describeDatabase('TASK-07 Orders (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let ownerId: string;
  const P: Record<string, string> = {};
  const C: Record<string, string> = {};
  let movementsAfterSetup = 0;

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
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  const order = (
    customerId: string,
    orderType: 'DIRECT' | 'WEBSITE',
    items: object[],
  ) =>
    api().post('/orders').set(as(staff)).send({ customerId, orderType, items });
  const newOrder = async (
    customerId: string,
    orderType: 'DIRECT' | 'WEBSITE' = 'DIRECT',
    qty = 1,
  ) => {
    const r = await order(customerId, orderType, [
      { productId: P.oil, quantity: qty },
    ]);
    expect(r.status).toBe(201);
    return body<OrderBody>(r);
  };
  const setStatus = (id: string, status: string) =>
    api().patch(`/orders/${id}/status`).set(as(staff)).send({ status });
  async function packAndReady(orderId: string) {
    const pk = await api().post('/packagings').set(as(staff)).send({ orderId });
    expect(pk.status).toBe(201);
    expect(
      (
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
          })
      ).status,
    ).toBe(200);
    const d = await api().post('/dispatches').set(as(staff)).send({ orderId });
    expect(d.status).toBe(201);
    const dispatchId = body<{ id: string }>(d).id;
    expect(
      (
        await api()
          .patch(`/dispatches/${dispatchId}/status`)
          .set(as(staff))
          .send({ status: 'READY' })
      ).status,
    ).toBe(200);
    return dispatchId;
  }

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 07 Owner',
        email: 'task07-owner@example.com',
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
    owner = await login('task07-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 07 Staff',
      email: 'task07-staff@example.com',
      password,
    });
    staff = await login('task07-staff@example.com');

    for (const [key, sku, name, price] of [
      ['oil', 'TEST-T07-OIL-25G', 'Test Oil', 120],
      ['soap', 'TEST-T07-SOAP-100G', 'Test Soap', 85.5],
    ] as const) {
      const r = await api()
        .post('/products')
        .set(as(owner))
        .send({
          sku,
          productName: name,
          variantOrSize: key === 'oil' ? '25g' : '100g',
          sellingPrice: price,
          packWeightValue: key === 'oil' ? 25 : 100,
          packWeightUnit: 'G',
        });
      P[key] = body<{ id: string }>(r).id;
    }
    for (const [num, qty, expiry] of [
      ['T07-A', 30, '2032-12-31'],
      ['T07-B', 20, '2032-12-31'],
      ['T07-OLD', 15, '2020-01-31'],
    ] as const) {
      const b = await api().post('/batches').set(as(owner)).send({
        productId: P.oil,
        batchNumber: num,
        expiryDate: expiry,
        plannedQuantity: qty,
        batchOwnerId: ownerId,
      });
      expect(b.status).toBe(201);
      await api()
        .post('/inventory/stock-movements')
        .set(as(owner))
        .send({
          batchId: body<{ id: string }>(b).id,
          productId: P.oil,
          movementType: 'IN',
          quantity: qty,
          note: 'opening stock (test)',
        });
    }
    for (const key of ['ok', 'inactive', 'merged', 'target', 'filter']) {
      const r = await api()
        .post('/customers')
        .set(as(owner))
        .send({ customerName: `Test Order ${key}` });
      C[key] = body<{ id: string }>(r).id;
    }
    await prisma.customer.update({
      where: { id: C.inactive },
      data: { isActive: false },
    });
    await prisma.customer.update({
      where: { id: C.merged },
      data: { mergedIntoId: C.target },
    });
    movementsAfterSetup = await prisma.stockMovement.count();
  });

  afterAll(async () => {
    if (process.env.TASK07_API_LOG) {
      await fs.writeFile(
        process.env.TASK07_API_LOG,
        `# TASK-07 API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | METHOD path | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('E1 missing / inactive / merged customer → 400; valid → 201 PENDING', async () => {
    const items = [{ productId: P.oil, quantity: 1 }];
    for (const [label, id] of [
      ['missing', '00000000-0000-4000-8000-000000000000'],
      ['inactive', C.inactive],
      ['merged', C.merged],
    ]) {
      const r = await call(
        'E1',
        `POST /orders ${label} customer`,
        400,
        order(id, 'DIRECT', items),
      );
      expect(r.status).toBe(400);
    }
    const ok = await call(
      'E1',
      'POST /orders valid customer',
      201,
      order(C.ok, 'DIRECT', items),
    );
    expect(ok.status).toBe(201);
    expect(body<OrderBody>(ok).status).toBe('PENDING');
  });

  it('E2 unitPrice sent → 400; stored price = sellingPrice; totals', async () => {
    const bad = await call(
      'E2',
      'POST /orders with unitPrice',
      400,
      order(C.ok, 'DIRECT', [{ productId: P.oil, quantity: 1, unitPrice: 1 }]),
    );
    expect(bad.status).toBe(400);
    expect(message(bad)).toContain('price comes from Product Master');
    const r = await call(
      'E2',
      'POST /orders 3 oil + 2 soap',
      201,
      order(C.ok, 'DIRECT', [
        { productId: P.oil, quantity: 3 },
        { productId: P.soap, quantity: 2 },
      ]),
    );
    const o = body<OrderBody>(r);
    const prices = o.items
      .map((i) => Number(i.unitPrice))
      .sort((a, b) => a - b);
    expect(prices).toEqual([85.5, 120]);
    const total = o.items.reduce(
      (s, i) => s + Number(i.quantity) * Number(i.unitPrice),
      0,
    );
    expect(total).toBe(531);
    log.push(
      `| E2 | stored prices / order total | 85.5, 120 / 531 | — | ${prices.join(', ')} / ${total} |`,
    );
  });

  it('E3 transitions', async () => {
    const a = await newOrder(C.ok);
    expect(
      (
        await call(
          'E3',
          'PENDING→DISPATCHED',
          400,
          setStatus(a.id, 'DISPATCHED'),
        )
      ).status,
    ).toBe(400);
    expect(
      (await call('E3', 'PENDING→CONFIRMED', 200, setStatus(a.id, 'CONFIRMED')))
        .status,
    ).toBe(200);
    const dispatchId = await packAndReady(a.id);
    expect(
      (
        await call(
          'E3',
          'dispatch READY→DISPATCHED (DIRECT, unpaid)',
          200,
          api()
            .patch(`/dispatches/${dispatchId}/status`)
            .set(as(staff))
            .send({ status: 'DISPATCHED' }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await call(
          'E3',
          'order →DISPATCHED (packed + dispatched)',
          200,
          setStatus(a.id, 'DISPATCHED'),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await call(
          'E3',
          'dispatch →DELIVERED',
          200,
          api()
            .patch(`/dispatches/${dispatchId}/status`)
            .set(as(staff))
            .send({ status: 'DELIVERED' }),
        )
      ).status,
    ).toBe(200);
    expect(
      (await call('E3', 'order →DELIVERED', 200, setStatus(a.id, 'DELIVERED')))
        .status,
    ).toBe(200);
    for (const s of ['PENDING', 'CONFIRMED', 'DISPATCHED', 'CANCELLED']) {
      expect(
        (await call('E3', `DELIVERED→${s}`, 400, setStatus(a.id, s))).status,
      ).toBe(400);
    }
    const b = await newOrder(C.ok);
    expect(
      (await call('E3', 'PENDING→CANCELLED', 200, setStatus(b.id, 'CANCELLED')))
        .status,
    ).toBe(200);
    const c = await newOrder(C.ok);
    await setStatus(c.id, 'CONFIRMED');
    expect(
      (
        await call(
          'E3',
          'CONFIRMED→CANCELLED',
          200,
          setStatus(c.id, 'CANCELLED'),
        )
      ).status,
    ).toBe(200);
  });

  it('E4 derived statuses', async () => {
    const get = async (id: string) =>
      body<OrderBody>(await api().get(`/orders/${id}`).set(as(staff)));
    const u = await newOrder(C.ok);
    expect((await get(u.id)).paymentStatus).toBe('UNPAID');
    const p = await newOrder(C.ok);
    await api()
      .post('/payments')
      .set(as(staff))
      .send({ orderId: p.id, mode: 'PENDING', amount: 0 }); // TASK-08 P3: PENDING ⇒ 0
    expect((await get(p.id)).paymentStatus).toBe('UNPAID'); // TASK-08: nothing collected
    const c = await newOrder(C.ok);
    await setStatus(c.id, 'CONFIRMED');
    await api()
      .post('/payments')
      .set(as(staff))
      .send({ orderId: c.id, mode: 'CASH', amount: 120 });
    const cash = await get(c.id);
    expect([
      cash.paymentStatus,
      cash.invoiceStatus,
      cash.dispatchStatus,
    ]).toEqual(['PAID', 'NOT_INVOICED', 'NOT_DISPATCHED']);
    const inv = await call(
      'E4',
      'POST /invoices (CASH paid)',
      201,
      api().post('/invoices').set(as(staff)).send({ orderId: c.id }),
    );
    expect(inv.status).toBe(201);
    expect((await get(c.id)).invoiceStatus).toBe('INVOICED');
    const list = body<OrderBody[]>(await api().get('/orders').set(as(staff)));
    expect(list.find((o) => o.id === c.id)?.invoiceStatus).toBe('INVOICED');
    log.push(
      '| E4 | derived: none / PENDING (0) / CASH / invoice | UNPAID / UNPAID / PAID / INVOICED | 200 | as expected |',
    );
  });

  it('E5 filters + export with filters', async () => {
    const mk = async (
      type: 'DIRECT' | 'WEBSITE',
      when: string,
      status?: string,
    ) => {
      const o = await newOrder(C.filter, type);
      await prisma.order.update({
        where: { id: o.id },
        data: { createdAt: new Date(when) },
      });
      if (status) await setStatus(o.id, status);
      return o.id;
    };
    await mk('DIRECT', '2031-03-01T06:00:00Z');
    await mk('WEBSITE', '2031-03-02T06:00:00Z');
    await mk('WEBSITE', '2031-03-03T06:00:00Z', 'CONFIRMED');
    await mk('WEBSITE', '2031-04-01T06:00:00Z', 'CANCELLED');
    const count = async (
      label: string,
      q: Record<string, string | number>,
      expected: number,
    ) => {
      const r = await call(
        'E5',
        `GET /orders ${label}`,
        `200 (${expected})`,
        api().get('/orders').query(q).set(as(staff)),
      );
      const n = body<unknown[]>(r).length;
      expect(n).toBe(expected);
      return r;
    };
    await count('customerId', { customerId: C.filter }, 4);
    await count(
      'customerId+source=WEBSITE',
      { customerId: C.filter, source: 'WEBSITE' },
      3,
    );
    await count(
      'customerId+status=CONFIRMED',
      { customerId: C.filter, status: 'CONFIRMED' },
      1,
    );
    await count(
      'customerId+from/to March 2031',
      { customerId: C.filter, from: '2031-03-01', to: '2031-03-31' },
      3,
    );
    await count(
      'to inclusive 2031-03-02',
      { customerId: C.filter, to: '2031-03-02' },
      2,
    );
    const total = await prisma.order.count({ where: { orderType: 'WEBSITE' } });
    await count('source=WEBSITE (all)', { source: 'WEBSITE' }, total);
    const paged = await count(
      'customerId page 2 size 3',
      { customerId: C.filter, page: 2, pageSize: 3 },
      1,
    );
    expect(paged.headers['x-total-count']).toBe('4');

    const csv = await call(
      'E5',
      'GET /reports/export/orders/csv?customerId&source=WEBSITE',
      200,
      api()
        .get('/reports/export/orders/csv')
        .query({ customerId: C.filter, source: 'WEBSITE' })
        .set(as(owner)),
    );
    const lines = csv.text.trim().split('\n');
    for (const col of [
      'Source',
      'Payment Status',
      'Invoice Status',
      'Dispatch Status',
    ])
      expect(lines[0]).toContain(col);
    expect(lines.length - 1).toBe(3);
    expect(
      lines
        .slice(1)
        .every((l) =>
          l.includes(',WEBSITE,UNPAID,NOT_INVOICED,NOT_DISPATCHED,'),
        ),
    ).toBe(true);
    log.push(
      `| E5 | CSV rows with filters / new columns | 3 / present | 200 | ${lines.length - 1} / present |`,
    );
  });

  it('E6 audit: create + 2 status changes = 3 entries; Staff 403', async () => {
    const o = await newOrder(C.ok);
    await setStatus(o.id, 'CONFIRMED');
    await setStatus(o.id, 'CANCELLED');
    const r = await call(
      'E6',
      'GET /audit-logs?entityType=Order&entityId (owner)',
      200,
      api()
        .get('/audit-logs')
        .query({ entityType: 'Order', entityId: o.id })
        .set(as(owner)),
    );
    const items = body<{
      items: {
        action: string;
        actorId: string;
        before: { status?: string } | null;
        after: { status?: string } | null;
      }[];
    }>(r).items.reverse();
    expect(items.map((i) => i.action)).toEqual([
      'order.create',
      'order.status',
      'order.status',
    ]);
    expect(
      items.map((i) => `${i.before?.status ?? '∅'}→${i.after?.status}`),
    ).toEqual(['∅→PENDING', 'PENDING→CONFIRMED', 'CONFIRMED→CANCELLED']);
    expect(items.every((i) => i.actorId)).toBe(true);
    log.push(
      `| E6 | audit entries | 3 with actor, from→to | 3 | ${items.map((i) => `${i.before?.status ?? '∅'}→${i.after?.status}`).join('; ')} |`,
    );
    expect(
      (
        await call(
          'E6',
          'GET /audit-logs (staff)',
          403,
          api()
            .get('/audit-logs')
            .query({ entityType: 'Order', entityId: o.id })
            .set(as(staff)),
        )
      ).status,
    ).toBe(403);
  });

  it('E7 WEBSITE unpaid dispatch → 409; after CASH ok; DIRECT unpaid ok', async () => {
    const w = await newOrder(C.ok, 'WEBSITE');
    await setStatus(w.id, 'CONFIRMED');
    const dispatchId = await packAndReady(w.id);
    const viaOrder = await call(
      'E7',
      'PATCH /orders →DISPATCHED (WEBSITE unpaid)',
      409,
      setStatus(w.id, 'DISPATCHED'),
    );
    expect(viaOrder.status).toBe(409);
    expect(message(viaOrder)).toBe(
      'Website orders must be paid before dispatch: record the payment first',
    );
    const viaDispatch = await call(
      'E7',
      'PATCH /dispatches →DISPATCHED (WEBSITE unpaid)',
      409,
      api()
        .patch(`/dispatches/${dispatchId}/status`)
        .set(as(staff))
        .send({ status: 'DISPATCHED' }),
    );
    expect(viaDispatch.status).toBe(409);
    await api()
      .post('/payments')
      .set(as(staff))
      .send({ orderId: w.id, mode: 'CASH', amount: 120 });
    expect(
      (
        await call(
          'E7',
          'PATCH /dispatches →DISPATCHED (WEBSITE after CASH)',
          200,
          api()
            .patch(`/dispatches/${dispatchId}/status`)
            .set(as(staff))
            .send({ status: 'DISPATCHED' }),
        )
      ).status,
    ).toBe(200);
    expect(
      body<OrderBody>(await api().get(`/orders/${w.id}`).set(as(staff))).status,
    ).toBe('DISPATCHED');
    const history = body<{ items: { action: string; actorId: string }[] }>(
      await api()
        .get('/audit-logs')
        .query({ entityType: 'Order', entityId: w.id })
        .set(as(owner)),
    ).items;
    expect(history.filter((h) => h.action === 'order.status')).toHaveLength(2);

    const d = await newOrder(C.ok, 'DIRECT');
    await setStatus(d.id, 'CONFIRMED');
    const dd = await packAndReady(d.id);
    expect(
      (
        await call(
          'E7',
          'PATCH /dispatches →DISPATCHED (DIRECT unpaid)',
          200,
          api()
            .patch(`/dispatches/${dd}/status`)
            .set(as(staff))
            .send({ status: 'DISPATCHED' }),
        )
      ).status,
    ).toBe(200);
  });

  it('E8 availability = summed saleable stock; ordering more is still 201', async () => {
    const r = await call(
      'E8',
      'GET /orders/availability?productIds=oil,soap',
      200,
      api()
        .get('/orders/availability')
        .query({ productIds: `${P.oil},${P.soap}` })
        .set(as(staff)),
    );
    const rows = body<{ productId: string; saleableStock: number }[]>(r);
    const oil = rows.find((x) => x.productId === P.oil)?.saleableStock;
    const soap = rows.find((x) => x.productId === P.soap)?.saleableStock;
    // TASK-13 WP-A: earlier packed orders took their stock out, so saleable =
    // the unexpired oil lots now (30 + 20 at setup, expired 15 excluded, minus packing).
    const unexpired = await prisma.batch.findMany({
      where: { productId: P.oil, expiryDate: { gte: new Date() } },
      select: { currentQuantity: true },
    });
    const expected = unexpired.reduce(
      (n, b) => n + Number(b.currentQuantity),
      0,
    );
    expect([oil, soap]).toEqual([expected, 0]);
    log.push(
      `| E8 | saleable oil (unexpired lots, expired 15 excluded) / soap | ${expected} / 0 | 200 | ${oil} / ${soap} |`,
    );
    expect(
      (
        await call(
          'E8',
          'POST /orders 80 oil (50 available)',
          201,
          order(C.ok, 'DIRECT', [{ productId: P.oil, quantity: 80 }]),
        )
      ).status,
    ).toBe(201);
  });

  it('E9 orders move stock only at packing (TASK-13 WP-A): one OUT per packed line, lots = setup − packed', async () => {
    const after = await prisma.stockMovement.count();
    const packSales = await prisma.sale.findMany({
      where: { orderId: { not: null }, stockMovementId: { not: null } },
      include: { stockMovement: true },
    });
    const packedOil = packSales
      .filter((s) => s.productId === P.oil)
      .reduce((n, s) => n + Number(s.quantity), 0);
    const lots = await prisma.batch.findMany({
      where: { productId: P.oil },
      select: { currentQuantity: true },
    });
    const lotSum = lots.reduce((n, l) => n + Number(l.currentQuantity), 0);
    log.push(
      `| E9 | movements after setup + packed lines = after all order actions; oil lots = 65 − packed | ${movementsAfterSetup} + ${packSales.length}; 65 − ${packedOil} | — | ${after}; ${lotSum} |`,
    );
    expect(after).toBe(movementsAfterSetup + packSales.length);
    expect(
      packSales.every(
        (s) =>
          s.stockMovement?.movementType === 'OUT' &&
          s.stockMovement.note?.endsWith(' packed'),
      ),
    ).toBe(true);
    expect(lotSum).toBe(65 - packedOil);
  });
});
