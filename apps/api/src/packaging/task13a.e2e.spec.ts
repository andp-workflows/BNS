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
 * TASK-13 WP-A: order fulfilment takes stock out at packing (BRD 10.3, 10.9,
 * 10.11, 12.1.5). Gated by TASK13A_E2E=1 on a disposable DATABASE_URL.
 * Synthetic data only.
 */
const describeDatabase =
  process.env.TASK13A_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => {
  const m = (r.body as { message?: unknown }).message;
  return Array.isArray(m) ? m.join('; ') : typeof m === 'string' ? m : '';
};
const sign: Record<string, number> = {
  IN: 1,
  RETURN: 1,
  OUT: -1,
  DAMAGE: -1,
  GIFT: -1,
  SAMPLE: -1,
};

describeDatabase('TASK-13 WP-A Order fulfilment stock (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  const id: Record<string, string> = {};
  const P: Record<string, string> = {};
  const B: Record<string, string> = {};

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  async function call(
    tag: string,
    label: string,
    expected: number,
    req: request.Test,
  ) {
    const res = await req;
    log.push(
      `| ${tag} | ${label} | ${expected} | ${res.status} | ${res.status >= 400 ? message(res).slice(0, 140).replace(/\|/g, '/') : ''} |`,
    );
    expect(res.status).toBe(expected);
    return res;
  }
  const note = (tag: string, label: string, expected: string, actual: string) =>
    log.push(`| ${tag} | ${label} | ${expected} | — | ${actual} |`);
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  const stock = async (batchId: string) =>
    Number(
      (await prisma.batch.findUniqueOrThrow({ where: { id: batchId } }))
        .currentQuantity,
    );
  async function lotEqualsMovements(batchId: string) {
    const moves = await prisma.stockMovement.findMany({ where: { batchId } });
    const net = moves.reduce(
      (s, m) => s + (sign[m.movementType] ?? 0) * Number(m.quantity),
      0,
    );
    return { stock: await stock(batchId), net };
  }
  async function lot(
    key: string,
    productKey: string,
    qty: number,
    expiry = '2032-12-31',
  ) {
    const b = await api()
      .post('/batches')
      .set(as(owner))
      .send({
        productId: P[productKey],
        batchNumber: `T13A-${key}`,
        expiryDate: expiry,
        plannedQuantity: Math.max(qty, 1),
        batchOwnerId: id.owner,
      });
    expect(b.status).toBe(201);
    B[key] = body<{ id: string }>(b).id;
    if (qty > 0) {
      const m = await api()
        .post('/inventory/stock-movements')
        .set(as(owner))
        .send({
          batchId: B[key],
          productId: P[productKey],
          movementType: 'IN',
          quantity: qty,
          note: 'opening stock (test)',
        });
      expect(m.status).toBe(201);
    }
  }
  const order = (
    productKey: string,
    quantity: number,
    orderType: 'DIRECT' | 'WEBSITE' = 'DIRECT',
  ) =>
    api()
      .post('/orders')
      .set(as(staff))
      .send({
        customerId: id.customer,
        orderType,
        items: [{ productId: P[productKey], quantity }],
      });
  /** Order → CONFIRMED → packaging record (PENDING). */
  async function readyToPack(
    productKey: string,
    quantity: number,
    type: 'DIRECT' | 'WEBSITE' = 'DIRECT',
  ) {
    const o = await order(productKey, quantity, type);
    expect(o.status).toBe(201);
    const orderId = body<{ id: string }>(o).id;
    expect(
      (
        await api()
          .patch(`/orders/${orderId}/status`)
          .set(as(staff))
          .send({ status: 'CONFIRMED' })
      ).status,
    ).toBe(200);
    const pk = await api().post('/packagings').set(as(staff)).send({ orderId });
    expect(pk.status).toBe(201);
    return { orderId, packagingId: body<{ id: string }>(pk).id };
  }
  const pack = (
    packagingId: string,
    lines: { p: string; b: string; q: number }[],
    token = staff,
  ) =>
    api()
      .patch(`/packagings/${packagingId}/status`)
      .set(as(token))
      .send({
        status: 'PACKED',
        lines: lines.map((l) => ({
          productId: P[l.p],
          batchId: B[l.b],
          quantity: l.q,
        })),
      });
  const availability = async (productKey: string) =>
    body<{ saleableStock: number; committed: number; available: number }[]>(
      await api()
        .get('/orders/availability')
        .query({ productIds: P[productKey] })
        .set(as(staff)),
    )[0];
  const counts = async () => ({
    movements: await prisma.stockMovement.count(),
    sales: await prisma.sale.count(),
    orders: await prisma.order.count(),
  });

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 13A Owner',
        email: 'task13a-owner@example.com',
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
    owner = await login('task13a-owner@example.com');
    const u = await api().post('/users').set(as(owner)).send({
      fullName: 'Task 13A Staff',
      email: 'task13a-staff@example.com',
      password,
    });
    id.staff = body<{ id: string }>(u).id;
    staff = await login('task13a-staff@example.com');

    for (const [k, name, size, price] of [
      ['A', 'Test Oil', '25g', 100],
      ['X', 'Test Soap', '100g', 90],
      ['C', 'Test Balm', '20g', 50],
      ['D', 'Test Mist', '50ml', 70],
      ['E', 'Test Scrub', '50g', 60],
    ] as const) {
      const p = await api()
        .post('/products')
        .set(as(owner))
        .send({
          sku: `TEST-T13A-${k}`,
          productName: name,
          variantOrSize: size,
          sellingPrice: price,
          packWeightValue: 25,
          packWeightUnit: 'G',
        });
      expect(p.status).toBe(201);
      P[k] = body<{ id: string }>(p).id;
    }
    await lot('B1', 'A', 10, '2032-12-31');
    await lot('B2', 'A', 10, '2031-06-30');
    await lot('B3', 'A', 1, '2033-01-31');
    await lot('B0', 'A', 0, '2030-01-31'); // no stock: never offered
    await lot('BX', 'A', 5, '2032-06-30');
    // BX becomes expired (test data only: a lot past its expiry date).
    await prisma.batch.update({
      where: { id: B.BX },
      data: { expiryDate: new Date('2025-01-01') },
    });
    await lot('XB', 'X', 5);
    await lot('C1', 'C', 10);
    await lot('R1', 'D', 1);
    await lot('E1', 'E', 6);
    const c = await api()
      .post('/customers')
      .set(as(owner))
      .send({ customerName: 'Test Pack Customer' });
    id.customer = body<{ id: string }>(c).id;
  });

  afterAll(async () => {
    if (process.env.TASK13A_API_LOG) {
      await fs.writeFile(
        process.env.TASK13A_API_LOG,
        `# TASK-13 WP-A API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | check | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('A15 batch-options: unexpired batches with stock, by expiry, nothing selected', async () => {
    const { packagingId } = await readyToPack('A', 1);
    id.optionsPackaging = packagingId;
    const r = await call(
      'A15',
      'GET /packagings/:id/batch-options',
      200,
      api().get(`/packagings/${packagingId}/batch-options`).set(as(staff)),
    );
    const opts = body<
      {
        productId: string;
        ordered: number;
        batches: Record<string, unknown>[];
      }[]
    >(r);
    expect(opts).toHaveLength(1);
    const nums = opts[0].batches.map((b) => b.batchNumber);
    expect(nums).toEqual(['T13A-B2', 'T13A-B1', 'T13A-B3']);
    expect(JSON.stringify(opts)).not.toMatch(/selected|default|suggest/i);
    note(
      'A15',
      'batch-options for product A',
      'B2, B1, B3 (expired BX and empty B0 left out); nothing selected',
      nums.join(', '),
    );
  });

  it('A1 + A13 DIRECT 3 × A packed from B1 ×2 + B2 ×1 → stock, movements, sales, audit; summary counts once', async () => {
    await new Promise((r) => setTimeout(r, 20));
    const marker = new Date().toISOString();
    await new Promise((r) => setTimeout(r, 20));
    const { orderId, packagingId } = await readyToPack('A', 3);
    id.order1 = orderId;
    const before = [await stock(B.B1), await stock(B.B2)];
    await call(
      'A1',
      'PATCH packaging PACKED lines B1×2 + B2×1 (Staff)',
      200,
      pack(packagingId, [
        { p: 'A', b: 'B1', q: 2 },
        { p: 'A', b: 'B2', q: 1 },
      ]),
    );
    const after = [await stock(B.B1), await stock(B.B2)];
    expect(after).toEqual([before[0] - 2, before[1] - 1]);
    const sales = await prisma.sale.findMany({
      where: { orderId },
      include: { stockMovement: true },
      orderBy: { quantity: 'desc' },
    });
    expect(sales.map((s) => [s.source, s.batchId, Number(s.quantity)])).toEqual(
      [
        ['DIRECT', B.B1, 2],
        ['DIRECT', B.B2, 1],
      ],
    );
    for (const s of sales) {
      expect(s.stockMovement?.movementType).toBe('OUT');
      expect(s.stockMovement?.userId).toBe(id.staff);
      expect(s.stockMovement?.customerId).toBe(id.customer);
      expect(s.stockMovement?.note).toBe(`Order ${orderId.slice(0, 8)} packed`);
      expect(Number(s.pendingAmount)).toBe(0);
    }
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'packaging.packed', entityId: packagingId },
    });
    const a = audit.after as { units: number; lines: unknown[] };
    expect([audit.actorId, a.units, a.lines.length]).toEqual([id.staff, 3, 2]);
    for (const k of ['B1', 'B2']) {
      const { stock: s, net } = await lotEqualsMovements(B[k]);
      expect(s).toBe(net);
    }
    note(
      'A1',
      'B1 / B2 stock before → after; sales; audit',
      'B1 −2, B2 −1; 2 OUT + 2 Sales with orderId/batchId/stockMovementId; audit units 3, 2 lines; lot = Σ movements',
      `B1 ${before[0]}→${after[0]}, B2 ${before[1]}→${after[1]}; ${sales.length} sales; audit units ${a.units}, ${a.lines.length} lines`,
    );

    const order1 = body<{
      packedLines: { batchNumber: string; quantity: number }[];
    }>(await api().get(`/orders/${orderId}`).set(as(staff)));
    expect(
      order1.packedLines.map((l) => `${l.batchNumber}×${l.quantity}`).sort(),
    ).toEqual(['T13A-B1×2', 'T13A-B2×1']);

    // A13: the packing counts once, as ORDER_PACKED with 3 units; no STOCK_UPDATE.
    const sum = body<{
      rows: {
        key: string;
        counts: Record<string, number>;
        orderUnits: number;
        unitsPacked: number;
      }[];
    }>(
      await api()
        .get('/reports/incentive-summary')
        .query({ groupBy: 'employee', from: marker })
        .set(as(owner)),
    );
    const row = sum.rows.find((r) => r.key === id.staff)!;
    const nz = Object.fromEntries(
      Object.entries(row.counts).filter(([, v]) => v),
    );
    expect(nz).toEqual({ ORDER_PACKED: 1 });
    expect([row.orderUnits, row.unitsPacked]).toEqual([3, 0]);
    note(
      'A13',
      'employee summary after the pack (Staff)',
      '{ORDER_PACKED:1}, orderUnits 3, no STOCK_UPDATE',
      `${JSON.stringify(nz)}, orderUnits ${row.orderUnits}`,
    );
  });

  it('A2 + A3 wrong totals, other product, expired, over stock → refused, nothing changed', async () => {
    const { packagingId } = await readyToPack('A', 2);
    const c0 = await counts();
    const s0 = [await stock(B.B1), await stock(B.B3), await stock(B.XB)];
    const cases: [string, number, { p: string; b: string; q: number }[]][] = [
      ['totals 1 ≠ ordered 2', 400, [{ p: 'A', b: 'B1', q: 1 }]],
      ['totals 3 ≠ ordered 2', 400, [{ p: 'A', b: 'B1', q: 3 }]],
      ['batch of another product', 400, [{ p: 'A', b: 'XB', q: 2 }]],
      ['expired batch', 400, [{ p: 'A', b: 'BX', q: 2 }]],
      ['2 from a batch with 1 left', 409, [{ p: 'A', b: 'B3', q: 2 }]],
      ['no lines', 400, []],
    ];
    for (const [label, expected, lines] of cases) {
      const r = await call(
        'A2/A3',
        `PACKED: ${label}`,
        expected,
        lines.length
          ? pack(packagingId, lines)
          : api()
              .patch(`/packagings/${packagingId}/status`)
              .set(as(staff))
              .send({ status: 'PACKED' }),
      );
      expect(r.status).toBe(expected);
    }
    expect(await counts()).toEqual(c0);
    expect([await stock(B.B1), await stock(B.B3), await stock(B.XB)]).toEqual(
      s0,
    );
    expect(
      (await prisma.packaging.findUniqueOrThrow({ where: { id: packagingId } }))
        .status,
    ).toBe('PENDING');
    note(
      'A2/A3',
      'movements / sales / orders and batch stock after the 6 refusals',
      'unchanged; packaging still PENDING',
      'unchanged; PENDING',
    );
  });

  it('A4 race: two orders packing the last unit of a batch in parallel → exactly one succeeds', async () => {
    const one = await readyToPack('D', 1);
    const two = await readyToPack('D', 1);
    const [r1, r2] = await Promise.all([
      pack(one.packagingId, [{ p: 'D', b: 'R1', q: 1 }]),
      pack(two.packagingId, [{ p: 'D', b: 'R1', q: 1 }]),
    ]);
    const statuses = [r1.status, r2.status].sort();
    log.push(
      `| A4 | 2 × pack last unit of R1 in parallel | 200 + 409 | ${r1.status}, ${r2.status} | ${[
        r1,
        r2,
      ]
        .filter((r) => r.status >= 400)
        .map(message)
        .join('')} |`,
    );
    expect(statuses).toEqual([200, 409]);
    expect(await stock(B.R1)).toBe(0);
    expect(await prisma.sale.count({ where: { batchId: B.R1 } })).toBe(1);
  });

  it('A5 packing an already packed order → 409, no second deduction', async () => {
    const pk = await prisma.packaging.findUniqueOrThrow({
      where: { orderId: id.order1 },
    });
    const s0 = await stock(B.B1);
    await call(
      'A5',
      'PACKED again (already packed)',
      409,
      pack(pk.id, [{ p: 'A', b: 'B1', q: 3 }]),
    );
    expect(await stock(B.B1)).toBe(s0);
    expect(await prisma.sale.count({ where: { orderId: id.order1 } })).toBe(2);
  });

  it('A6 availability: stock 10, CONFIRMED unpacked 4 → committed 4, available 6; after packing → 6 / 0 / 6', async () => {
    const before = await availability('C');
    expect(before).toMatchObject({
      saleableStock: 10,
      committed: 0,
      available: 10,
    });
    const { packagingId } = await readyToPack('C', 4);
    const open = await availability('C');
    expect(open).toMatchObject({
      saleableStock: 10,
      committed: 4,
      available: 6,
    });
    await call(
      'A6',
      'pack 4 × C from C1',
      200,
      pack(packagingId, [{ p: 'C', b: 'C1', q: 4 }]),
    );
    const packed = await availability('C');
    expect(packed).toMatchObject({
      saleableStock: 6,
      committed: 0,
      available: 6,
    });
    note(
      'A6',
      'C saleable/committed/available: before → open order 4 → packed',
      '10/0/10 → 10/4/6 → 6/0/6',
      [before, open, packed]
        .map((x) => `${x.saleableStock}/${x.committed}/${x.available}`)
        .join(' → '),
    );
  });

  it('A7 + A8 WEBSITE beyond available → 409 (nothing created); within → 201; parallel 4+4 of 6 → one 201; DIRECT beyond → 201 with warnings', async () => {
    const c0 = await prisma.order.count();
    const over = await call(
      'A7',
      'WEBSITE 7 × C (available 6)',
      409,
      order('C', 7, 'WEBSITE'),
    );
    expect(message(over)).toBe(
      'Not enough stock for Test Balm 20g: 6 available',
    );
    expect(await prisma.order.count()).toBe(c0);
    await call(
      'A7',
      'WEBSITE 6 × C (available 6)',
      201,
      order('C', 6, 'WEBSITE'),
    );
    const [w1, w2] = await Promise.all([
      order('E', 4, 'WEBSITE'),
      order('E', 4, 'WEBSITE'),
    ]);
    log.push(
      `| A7 | 2 × WEBSITE 4 × E in parallel (available 6) | 201 + 409 | ${w1.status}, ${w2.status} | |`,
    );
    expect([w1.status, w2.status].sort()).toEqual([201, 409]);
    const d = await call(
      'A8',
      'DIRECT 2 × C (available 0)',
      201,
      order('C', 2, 'DIRECT'),
    );
    const warnings = body<{
      warnings: { productId: string; requested: number; available: number }[];
    }>(d).warnings;
    expect(warnings).toEqual([{ productId: P.C, requested: 2, available: 0 }]);
    note(
      'A8',
      'DIRECT beyond available: warnings',
      '[{requested 2, available 0}]',
      JSON.stringify(
        warnings.map((w) => ({
          requested: w.requested,
          available: w.available,
        })),
      ),
    );
  });

  it('A9 cancel packed, not dispatched: Staff 403; Owner 200 → RETURN to the same batches; sales report excludes it', async () => {
    const s0 = [await stock(B.B1), await stock(B.B2)];
    await call(
      'A9',
      'Staff cancels packed order',
      403,
      api()
        .patch(`/orders/${id.order1}/status`)
        .set(as(staff))
        .send({ status: 'CANCELLED' }),
    );
    expect([await stock(B.B1), await stock(B.B2)]).toEqual(s0);
    await call(
      'A9',
      'Owner cancels packed order',
      200,
      api()
        .patch(`/orders/${id.order1}/status`)
        .set(as(owner))
        .send({ status: 'CANCELLED' }),
    );
    expect([await stock(B.B1), await stock(B.B2)]).toEqual([
      s0[0] + 2,
      s0[1] + 1,
    ]);
    const returns = await prisma.stockMovement.findMany({
      where: {
        movementType: 'RETURN',
        note: `Order ${id.order1.slice(0, 8)} cancelled`,
      },
    });
    expect(returns.map((m) => [m.batchId, Number(m.quantity)]).sort()).toEqual(
      [
        [B.B1, 2],
        [B.B2, 1],
      ].sort(),
    );
    const audit = await prisma.auditLog.count({
      where: { action: 'order.cancel_return', entityId: id.order1 },
    });
    expect(audit).toBe(1);
    const report = body<{ orderId: string | null }[]>(
      await api().get('/reports/sales').set(as(owner)),
    );
    expect(report.some((s) => s.orderId === id.order1)).toBe(false);
    for (const k of ['B1', 'B2']) {
      const { stock: s, net } = await lotEqualsMovements(B[k]);
      expect(s).toBe(net);
    }
    note(
      'A9',
      'B1 / B2 after Owner cancel; RETURN movements; sales report',
      '+2 / +1; 2 RETURN; order not in report',
      `${s0[0]}→${await stock(B.B1)} / ${s0[1]}→${await stock(B.B2)}; ${returns.length} RETURN; in report: no`,
    );
    // A cancelled order never ships.
    const pk = await prisma.packaging.findUniqueOrThrow({
      where: { orderId: id.order1 },
    });
    expect(pk.status).toBe('PACKED');
    const dsp = await api()
      .post('/dispatches')
      .set(as(staff))
      .send({ orderId: id.order1 });
    expect(dsp.status).toBeGreaterThanOrEqual(400);
  });

  it('A10 + A14 WEBSITE unpaid cannot dispatch; paid → pack → dispatch → deliver; stock out once; dispatched order cannot be cancelled', async () => {
    const { orderId, packagingId } = await readyToPack('A', 1, 'WEBSITE');
    const s0 = await stock(B.B1);
    await call(
      'A14',
      'pack WEBSITE 1 × A from B1',
      200,
      pack(packagingId, [{ p: 'A', b: 'B1', q: 1 }]),
    );
    const d = await api().post('/dispatches').set(as(staff)).send({ orderId });
    const dispatchId = body<{ id: string }>(d).id;
    const to = (s: string) =>
      api()
        .patch(`/dispatches/${dispatchId}/status`)
        .set(as(staff))
        .send({ status: s });
    await call('A14', 'dispatch READY', 200, to('READY'));
    await call(
      'A14',
      'dispatch DISPATCHED (unpaid WEBSITE)',
      409,
      to('DISPATCHED'),
    );
    await call(
      'A14',
      'POST /payments ₹100',
      201,
      api()
        .post('/payments')
        .set(as(staff))
        .send({ orderId, mode: 'CASH', amount: 100 }),
    );
    await call('A14', 'dispatch DISPATCHED (paid)', 200, to('DISPATCHED'));
    await call(
      'A10',
      'Owner cancels a DISPATCHED order',
      400,
      api()
        .patch(`/orders/${orderId}/status`)
        .set(as(owner))
        .send({ status: 'CANCELLED' }),
    );
    await call('A14', 'dispatch DELIVERED', 200, to('DELIVERED'));
    expect(await stock(B.B1)).toBe(s0 - 1);
    expect(
      await prisma.stockMovement.count({
        where: { note: `Order ${orderId.slice(0, 8)} packed` },
      }),
    ).toBe(1);
    expect(
      body<{ status: string }>(
        await api().get(`/orders/${orderId}`).set(as(staff)),
      ).status,
    ).toBe('DELIVERED');
  });

  it('A11 POST /sales with the orderId of a packed order → 409', async () => {
    const pk = await prisma.packaging.findFirstOrThrow({
      where: { status: 'PACKED', order: { status: 'DELIVERED' } },
    });
    await call(
      'A11',
      'POST /sales DIRECT with orderId of a packed order',
      409,
      api().post('/sales').set(as(owner)).send({
        source: 'DIRECT',
        orderId: pk.orderId,
        productId: P.A,
        batchId: B.B1,
        quantity: 1,
        paymentStatus: 'PAID',
      }),
    );
  });

  it('A12 dues: packing creates no due; order dues still come only from Payment', async () => {
    const { orderId, packagingId } = await readyToPack('A', 2); // ₹200
    await api()
      .post('/payments')
      .set(as(staff))
      .send({ orderId, mode: 'CASH', amount: 50 });
    const dues = async () =>
      body<{ totalDue: number; rows: { id: string; due: number }[] }>(
        await api().get('/payments/dues').set(as(owner)),
      );
    const before = await dues();
    await call(
      'A12',
      'pack 2 × A',
      200,
      pack(packagingId, [{ p: 'A', b: 'B2', q: 2 }]),
    );
    const after = await dues();
    expect(after.totalDue).toBe(before.totalDue);
    expect(after.rows.find((r) => r.id === orderId)?.due).toBe(150);
    const saleIds = (await prisma.sale.findMany({ where: { orderId } })).map(
      (s) => s.id,
    );
    expect(after.rows.some((r) => saleIds.includes(r.id))).toBe(false);
    note(
      'A12',
      'dues total before → after packing; this order due',
      'unchanged; 150 (200 − 50)',
      `${before.totalDue} → ${after.totalDue}; ${after.rows.find((r) => r.id === orderId)?.due}`,
    );
  });

  it('A16 legacy check: no order-linked sales with a stock movement outside packing on a fresh DB', async () => {
    const legacy = await prisma.sale.count({
      where: {
        orderId: { not: null },
        stockMovementId: { not: null },
        NOT: { stockMovement: { note: { endsWith: ' packed' } } },
      },
    });
    expect(legacy).toBe(0);
    note(
      'A16',
      'orders with legacy order-linked stock sales (fresh DB)',
      '0',
      `${legacy}`,
    );
  });
});
