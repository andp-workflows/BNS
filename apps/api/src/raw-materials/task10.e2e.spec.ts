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
 * TASK-10 Employee activity & raw-material references (BRD v1.2 §10.16–10.18).
 * Gated by TASK10_E2E=1 on a disposable DATABASE_URL. Synthetic data, 2 staff + owner.
 */
const describeDatabase =
  process.env.TASK10_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => {
  const m = (r.body as { message?: unknown }).message;
  return typeof m === 'string' ? m : JSON.stringify(m ?? '');
};
interface Person {
  id?: string;
  fullName: string;
}
interface Card {
  owner: Person;
  createdBy: { by: Person; source: string } | null;
  productions: { recordedBy: Person | null }[];
  packing: { units: number; by: Person; source: string }[];
  rawMaterials: { materialName: string }[];
  movements: { by: Person }[];
}
interface Summary {
  groupBy: string;
  rows: {
    key: string;
    label: string;
    counts: Record<string, number>;
    total: number;
    unitsPacked: number;
    stockQty: number;
  }[];
  totals: {
    counts: Record<string, number>;
    total: number;
    unitsPacked: number;
    stockQty: number;
  };
  incentiveFormula: string;
}

describeDatabase('TASK-10 Employee activity & raw materials (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staffA: string;
  let staffB: string;
  const id: Record<string, string> = {};
  let marker = '';

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  async function call(
    tag: string,
    label: string,
    expected: number | string,
    req: request.Test,
  ) {
    const res = await req;
    log.push(
      `| ${tag} | ${label} | ${expected} | ${res.status} | ${res.status >= 400 ? message(res).slice(0, 140).replace(/\|/g, '/') : ''} |`,
    );
    return res;
  }
  const note = (tag: string, label: string, expected: string, actual: string) =>
    log.push(`| ${tag} | ${label} | ${expected} | — | ${actual} |`);
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  const rm = (t: string, payload: object) =>
    api().post('/raw-material-references').set(as(t)).send(payload);
  const card = async (batchId: string) =>
    body<Card>(await api().get(`/batches/${batchId}/card`).set(as(owner)));
  const summary = (q: Record<string, string>, t = owner) =>
    api().get('/reports/incentive-summary').query(q).set(as(t));
  async function krishnaLot(
    t: string,
    num: string,
    productId: string,
    ownerId: string,
    produce = 0,
    pack = 0,
  ) {
    const b = await api().post('/batches').set(as(t)).send({
      productId,
      batchNumber: num,
      expiryDate: '2032-12-31',
      plannedQuantity: 100,
      batchOwnerId: ownerId,
    });
    expect(b.status).toBe(201);
    const lotId = body<{ id: string }>(b).id;
    if (produce) {
      const p = await api()
        .post(`/batches/${lotId}/production`)
        .set(as(t))
        .send({ manufacturedQuantity: produce });
      expect(p.status).toBe(201);
      if (pack) {
        const k = await api()
          .post(
            `/batches/${lotId}/production/${body<{ id: string }>(p).id}/pack`,
          )
          .set(as(t))
          .send({ packedQuantity: pack });
        expect(k.status).toBe(201);
      }
    }
    return lotId;
  }
  const bulkPack = async (t: string, units: number) => {
    const r = await api()
      .post(`/bulk-batches/${id.bulk}/pack`)
      .set(as(t))
      .send({ lines: [{ productId: id.oil25, units }] });
    expect(r.status).toBe(201);
  };
  const counts = async () => ({
    movements: await prisma.stockMovement.count(),
    orders: await prisma.order.count(),
    payments: await prisma.payment.count(),
    sales: await prisma.sale.count(),
  });

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 10 Owner',
        email: 'task10-owner@example.com',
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
    owner = await login('task10-owner@example.com');
    for (const k of ['A', 'B']) {
      const u = await api()
        .post('/users')
        .set(as(owner))
        .send({
          fullName: `Staff ${k}`,
          email: `task10-staff-${k.toLowerCase()}@example.com`,
          password,
        });
      id[`staff${k}`] = body<{ id: string }>(u).id;
    }
    staffA = await login('task10-staff-a@example.com');
    staffB = await login('task10-staff-b@example.com');

    for (const [k, sku, name, size, price, w] of [
      ['oil25', 'TEST-T10-OIL-25G', 'Test Oil', '25g', 120, 25],
      ['soap', 'TEST-T10-SOAP-100G', 'Test Soap', '100g', 90, 100],
    ] as const) {
      const p = await api().post('/products').set(as(owner)).send({
        sku,
        productName: name,
        variantOrSize: size,
        sellingPrice: price,
        packWeightValue: w,
        packWeightUnit: 'G',
      });
      id[k] = body<{ id: string }>(p).id;
    }
    // Setup (before the E5 marker): an Owner lot with stock, a bulk batch by Owner, a LOCKED market with stock sent.
    id.lot0 = await krishnaLot(owner, 'T10-L0', id.soap, id.owner);
    await api().post('/inventory/stock-movements').set(as(owner)).send({
      batchId: id.lot0,
      productId: id.soap,
      movementType: 'IN',
      quantity: 50,
      note: 'opening stock (test)',
    });
    const bulk = await api().post('/bulk-batches').set(as(owner)).send({
      code: 'TO-T10',
      formulationName: 'Test Oil',
      unit: 'G',
      manufacturedQuantity: 10000,
      manufacturedAt: '2026-11-01',
      expiryDate: '2032-12-31',
    });
    expect(bulk.status).toBe(201);
    id.bulk = body<{ id: string }>(bulk).id;
    const day = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: '2031-07-01', venue: 'Test Venue' });
    id.day = body<{ id: string }>(day).id;
    await api().post('/farmer-market/market-stocks').set(as(owner)).send({
      marketDayId: id.day,
      productId: id.soap,
      batchId: id.lot0,
      quantitySent: 10,
    });
    await api()
      .patch(`/farmer-market/market-days/${id.day}/status`)
      .set(as(owner))
      .send({ status: 'LOCKED' });
    const c = await api()
      .post('/customers')
      .set(as(owner))
      .send({ customerName: 'Test Activity Customer' });
    id.customer = body<{ id: string }>(c).id;
  });

  afterAll(async () => {
    if (process.env.TASK10_API_LOG) {
      await fs.writeFile(
        process.env.TASK10_API_LOG,
        `# TASK-10 API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | METHOD path | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('E1 RM reference: batch ok, bulk ok, both/neither 400, Staff ok, on the card, stock unchanged', async () => {
    const before = Number(
      (await prisma.batch.findUniqueOrThrow({ where: { id: id.lot0 } }))
        .currentQuantity,
    );
    expect(
      (
        await call(
          'E1',
          'POST RM with batchId (Staff A)',
          201,
          rm(staffA, {
            batchId: id.lot0,
            materialName: 'Coconut oil',
            quantity: 2.5,
            unit: 'kg',
          }),
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await call(
          'E1',
          'POST RM with bulkBatchId (Staff B)',
          201,
          rm(staffB, {
            bulkBatchId: id.bulk,
            materialName: 'Beeswax',
            quantity: 400,
            unit: 'g',
          }),
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await call(
          'E1',
          'POST RM with both ids',
          400,
          rm(staffA, {
            batchId: id.lot0,
            bulkBatchId: id.bulk,
            materialName: 'X',
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await call(
          'E1',
          'POST RM with neither id',
          400,
          rm(staffA, { materialName: 'X' }),
        )
      ).status,
    ).toBe(400);
    const c = await card(id.lot0);
    expect(c.rawMaterials.map((r) => r.materialName)).toEqual(['Coconut oil']);
    const after = Number(
      (await prisma.batch.findUniqueOrThrow({ where: { id: id.lot0 } }))
        .currentQuantity,
    );
    expect(after).toBe(before);
    note(
      'E1',
      'card RM list / lot stock before→after',
      'Coconut oil / unchanged',
      `${c.rawMaterials.map((r) => r.materialName).join(', ')} / ${before}→${after}`,
    );
  });

  it('E2 autocomplete returns the distinct material names', async () => {
    await rm(staffA, {
      batchId: id.lot0,
      materialName: 'Coconut oil',
      note: 'second drum',
    });
    const names = body<string[]>(
      await call(
        'E2',
        'GET /raw-material-references/materials',
        200,
        api().get('/raw-material-references/materials').set(as(staffA)),
      ),
    );
    expect(names).toEqual(['Beeswax', 'Coconut oil']);
    note(
      'E2',
      'distinct names (Coconut oil entered twice)',
      'Beeswax, Coconut oil',
      names.join(', '),
    );
  });

  it('E3 Krishna batch create + production + pack by Staff A → audited as A; owner stays as set', async () => {
    id.lot3 = await krishnaLot(staffA, 'T10-L3', id.soap, id.owner, 30, 10);
    const audit = body<{ items: { action: string; actorId: string }[] }>(
      await call(
        'E3',
        'GET /audit-logs?entityType=Batch&entityId',
        200,
        api()
          .get('/audit-logs')
          .query({ entityType: 'Batch', entityId: id.lot3 })
          .set(as(owner)),
      ),
    ).items;
    const actions = audit.map((x) => x.action).sort();
    expect(actions).toEqual(['batch.create', 'batch.pack', 'batch.production']);
    expect(audit.every((x) => x.actorId === id.staffA)).toBe(true);
    const c = await card(id.lot3);
    expect([
      c.owner.fullName,
      c.createdBy?.by.fullName,
      c.productions[0].recordedBy?.fullName,
      c.packing[0].by.fullName,
    ]).toEqual(['Task 10 Owner', 'Staff A', 'Staff A', 'Staff A']);
    note(
      'E3',
      'audit actions (actor) / card owner, creator, producer, packer',
      'batch.create+production+pack (A) / Owner, A, A, A',
      `${actions.join('+')} (A) / ${c.owner.fullName}, ${c.createdBy?.by.fullName}, ${c.productions[0].recordedBy?.fullName}, ${c.packing[0].by.fullName}`,
    );
  });

  it('E4 bulk by Owner, pack by Staff B → creator Owner, packer B, child-lot owner B', async () => {
    await bulkPack(staffB, 20);
    const detail = body<{ skus: { batchId: string }[] }>(
      await api().get(`/bulk-batches/${id.bulk}`).set(as(owner)),
    );
    id.child = detail.skus[0].batchId;
    const c = await card(id.child);
    expect([
      c.createdBy?.source,
      c.createdBy?.by.fullName,
      c.packing[0].by.fullName,
      c.owner.fullName,
    ]).toEqual(['bulk', 'Task 10 Owner', 'Staff B', 'Staff B']);
    note(
      'E4',
      'child lot card: created by / packer / owner',
      'Owner (bulk) / B / B',
      `${c.createdBy?.by.fullName} (${c.createdBy?.source}) / ${c.packing[0].by.fullName} / ${c.owner.fullName}`,
    );
  });

  it('E5 summary by employee: exact counts, packing not double counted', async () => {
    await new Promise((r) => setTimeout(r, 20));
    marker = new Date().toISOString();
    await new Promise((r) => setTimeout(r, 20));
    // Staff A: 1 batch, 1 production, 1 pack (40), 2 RM refs
    id.lot5 = await krishnaLot(staffA, 'T10-L5', id.soap, id.staffA, 50, 40);
    await rm(staffA, {
      batchId: id.lot5,
      materialName: 'Shea butter',
      quantity: 1,
      unit: 'kg',
    });
    await rm(staffA, {
      batchId: id.lot5,
      materialName: 'Coconut oil',
      quantity: 0.5,
      unit: 'kg',
    });
    // Staff B: 1 bulk pack run (100 units), 1 market gift
    await bulkPack(staffB, 100);
    const g = await api()
      .post('/farmer-market/market-movements')
      .set(as(staffB))
      .send({
        marketDayId: id.day,
        productId: id.soap,
        batchId: id.lot0,
        movementType: 'GIFT',
        quantity: 1,
      });
    expect(g.status).toBe(201);
    // Owner: 1 payment update
    const ord = await api()
      .post('/orders')
      .set(as(owner))
      .send({
        customerId: id.customer,
        orderType: 'DIRECT',
        items: [{ productId: id.soap, quantity: 1 }],
      });
    expect(
      (
        await api()
          .post('/payments')
          .set(as(owner))
          .send({
            orderId: body<{ id: string }>(ord).id,
            mode: 'CASH',
            amount: 90,
          })
      ).status,
    ).toBe(201);

    const s = body<Summary>(
      await call(
        'E5',
        'GET /reports/incentive-summary?groupBy=employee&from=<marker>',
        200,
        summary({ groupBy: 'employee', from: marker }),
      ),
    );
    const row = (uid: string) => s.rows.find((r) => r.key === uid)!;
    const nz = (r: Summary['rows'][number]) =>
      Object.fromEntries(Object.entries(r.counts).filter(([, v]) => v));
    expect(nz(row(id.staffA))).toEqual({
      BATCH_CREATED: 1,
      PRODUCTION_ENTRY: 1,
      PACKING: 1,
      RAW_MATERIAL_REF: 2,
    });
    expect([row(id.staffA).unitsPacked, row(id.staffA).stockQty]).toEqual([
      40, 0,
    ]);
    expect(nz(row(id.staffB))).toEqual({ PACKING: 1, MARKET_ENTRY: 1 });
    expect([row(id.staffB).unitsPacked, row(id.staffB).stockQty]).toEqual([
      100, 1,
    ]);
    expect(nz(row(id.owner))).toEqual({ PAYMENT_UPDATE: 1 });
    expect([
      s.totals.total,
      s.totals.unitsPacked,
      s.totals.stockQty,
      s.totals.counts.STOCK_UPDATE,
    ]).toEqual([8, 140, 1, 0]);
    expect(s.incentiveFormula).toBe('not configured (awaiting Bhini approval)');
    expect(JSON.stringify(s)).not.toMatch(/amount|rupee|₹|incentiveValue/i);
    for (const [who, uid] of [
      ['Staff A', id.staffA],
      ['Staff B', id.staffB],
      ['Owner', id.owner],
    ] as const) {
      const r = row(uid);
      note(
        'E5',
        `${who}`,
        '',
        `${JSON.stringify(nz(r))} · units ${r.unitsPacked} · stock qty ${r.stockQty} · total ${r.total}`,
      );
    }
    note(
      'E5',
      'grand total / units / stock qty / STOCK_UPDATE (the 2 pack IN movements)',
      '8 / 140 / 1 / 0',
      `${s.totals.total} / ${s.totals.unitsPacked} / ${s.totals.stockQty} / ${s.totals.counts.STOCK_UPDATE}`,
    );
  });

  it('E6 groupBy product and batch reconcile with E5 totals', async () => {
    const byEmp = body<Summary>(
      await summary({ groupBy: 'employee', from: marker }),
    );
    for (const g of ['product', 'batch']) {
      const s = body<Summary>(
        await call(
          'E6',
          `GET summary groupBy=${g}&from=<marker>`,
          200,
          summary({ groupBy: g, from: marker }),
        ),
      );
      expect(s.totals).toEqual(byEmp.totals);
      expect(s.rows.reduce((n, r) => n + r.total, 0)).toBe(8);
      note(
        'E6',
        `groupBy=${g}: rows / grand total / units`,
        `— / 8 / 140`,
        `${s.rows.map((r) => `${r.label}:${r.total}`).join(', ')} / ${s.totals.total} / ${s.totals.unitsPacked}`,
      );
    }
  });

  it('E7 from/to excludes out-of-range activity; CSV rows = API rows', async () => {
    const before = body<Summary>(
      await call(
        'E7',
        'GET summary groupBy=employee&to=<before marker>',
        200,
        summary({
          groupBy: 'employee',
          to: new Date(new Date(marker).getTime() - 5).toISOString(),
        }),
      ),
    );
    expect(
      before.rows.find((r) => r.key === id.staffA)?.counts.RAW_MATERIAL_REF ??
        0,
    ).toBe(2); // the two E1/E2 refs only
    expect(
      before.rows.find((r) => r.key === id.owner)?.counts.PAYMENT_UPDATE ?? 0,
    ).toBe(0);
    const api1 = body<Summary>(
      await summary({ groupBy: 'employee', from: marker }),
    );
    const csv = await call(
      'E7',
      'GET /reports/export/incentive-summary/csv?groupBy=employee&from=<marker>',
      200,
      api()
        .get('/reports/export/incentive-summary/csv')
        .query({ groupBy: 'employee', from: marker })
        .set(as(owner)),
    );
    const lines = csv.text.trim().split('\n');
    const head = lines[0].split(',');
    expect(lines.length - 1).toBe(api1.rows.length);
    const csvTotal = lines
      .slice(1)
      .reduce((n, l) => n + Number(l.split(',')[head.indexOf('Total')]), 0);
    expect(csvTotal).toBe(api1.totals.total);
    note(
      'E7',
      'before-marker A RM refs / Owner payments; CSV rows / total vs API',
      '2 / 0; 3 / 8',
      `${before.rows.find((r) => r.key === id.staffA)?.counts.RAW_MATERIAL_REF ?? 0} / ${before.rows.find((r) => r.key === id.owner)?.counts.PAYMENT_UPDATE ?? 0}; ${lines.length - 1} / ${csvTotal}`,
    );
  });

  it('E8 no params → the legacy response shape is unchanged', async () => {
    const r = await call(
      'E8',
      'GET /reports/incentive-summary (no params, Owner)',
      200,
      // TASK-11 D2: reports are Owner only (was Staff here).
      api().get('/reports/incentive-summary').set(as(owner)),
    );
    const rows = body<Record<string, unknown>[]>(r);
    expect(Array.isArray(rows)).toBe(true);
    expect(Object.keys(rows[0]).sort()).toEqual([
      'email',
      'employeeName',
      'isActive',
      'role',
      'totalActivities',
      'totalQuantity',
      'userId',
    ]);
    note(
      'E8',
      'legacy keys',
      'email, employeeName, isActive, role, totalActivities, totalQuantity, userId',
      Object.keys(rows[0]).sort().join(', '),
    );
  });

  // TASK-11 D2 (BRD 10.13): the legacy call is now Owner only too.
  it('E9 Staff: filtered summary 403, CSV 403, legacy call 403', async () => {
    expect(
      (
        await call(
          'E9',
          'GET summary groupBy=employee (Staff)',
          403,
          summary({ groupBy: 'employee' }, staffB),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await call(
          'E9',
          'GET summary CSV (Staff)',
          403,
          api().get('/reports/export/incentive-summary/csv').set(as(staffB)),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await call(
          'E9',
          'GET summary no params (Staff)',
          403,
          api().get('/reports/incentive-summary').set(as(staffB)),
        )
      ).status,
    ).toBe(403);
  });

  it('E10 no stock movement / order / payment / sale change from R1–R3 actions', async () => {
    const before = await counts();
    const lot = Number(
      (await prisma.batch.findUniqueOrThrow({ where: { id: id.lot5 } }))
        .currentQuantity,
    );
    await rm(staffA, {
      batchId: id.lot5,
      materialName: 'Shea butter',
      note: 'correction: 1.2 kg (test)',
    });
    await rm(owner, { bulkBatchId: id.bulk, materialName: 'Beeswax' });
    await card(id.lot5);
    await summary({ groupBy: 'batch' });
    await api()
      .get('/reports/export/incentive-summary/csv')
      .query({ groupBy: 'product' })
      .set(as(owner));
    await api().get('/reports/incentive-summary').set(as(owner));
    const after = await counts();
    const lotAfter = Number(
      (await prisma.batch.findUniqueOrThrow({ where: { id: id.lot5 } }))
        .currentQuantity,
    );
    expect(after).toEqual(before);
    expect(lotAfter).toBe(lot);
    note(
      'E10',
      'movements/orders/payments/sales and lot stock, before → after',
      'unchanged',
      `${JSON.stringify(before)} → ${JSON.stringify(after)}; lot ${lot} → ${lotAfter}`,
    );
  });
});
