import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';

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
import { countsAgainstLot } from './market-stock';
import { runPreorderImport } from './preorder-import';

/**
 * TASK-06 Farmers Market e2e (BRD v1.2 §10.4). Gated by TASK06_E2E=1 on a
 * disposable DATABASE_URL. Synthetic data only. When TASK06_API_LOG is set,
 * every HTTP status is written there as a markdown table.
 */
const describeDatabase =
  process.env.TASK06_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => {
  const m = (r.body as { message?: unknown }).message;
  return typeof m === 'string' ? m : JSON.stringify(m ?? '');
};

describeDatabase('TASK-06 Farmers Market (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let ownerId: string;
  let productId: string;
  let lotA: string;
  let lotB: string;
  const day: Record<string, string> = {};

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

  const newDay = (marketDate: string, venue: string) =>
    api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate, venue });
  const setStatus = (
    id: string,
    token: string,
    status: string,
    note?: string,
  ) =>
    api()
      .patch(`/farmer-market/market-days/${id}/status`)
      .set(as(token))
      .send({ status, ...(note ? { note } : {}) });
  const transfer = (
    marketDayId: string,
    batchId: string,
    quantitySent: number,
    token = staff,
  ) =>
    api()
      .post('/farmer-market/market-stocks')
      .set(as(token))
      .send({ marketDayId, productId, batchId, quantitySent });
  const walkIn = (
    marketDayId: string,
    batchId: string,
    quantity: number,
    extra: Record<string, unknown> = {},
  ) =>
    api()
      .post(`/farmer-market/market-days/${marketDayId}/walk-in`)
      .set(as(staff))
      .send({
        lines: [{ productId, batchId, quantity }],
        payment: { status: 'PAID', mode: 'CASH' },
        ...extra,
      });
  const movement = (
    marketDayId: string,
    batchId: string,
    movementType: string,
    quantity: number,
  ) =>
    api()
      .post('/farmer-market/market-movements')
      .set(as(staff))
      .send({ marketDayId, productId, batchId, movementType, quantity });
  const lines = async (marketDayId: string) =>
    body<{ batchId: string; remaining: number; unaccounted: boolean }[]>(
      await api()
        .get(`/farmer-market/market-days/${marketDayId}/stock-lines`)
        .set(as(staff)),
    );
  const lotStock = async (id: string) =>
    Number(
      (await prisma.batch.findUniqueOrThrow({ where: { id } })).currentQuantity,
    );

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 06 Owner',
        email: 'task06-owner@example.com',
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
    owner = await login('task06-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 06 Staff',
      email: 'task06-staff@example.com',
      password,
    });
    staff = await login('task06-staff@example.com');

    const p = await api().post('/products').set(as(owner)).send({
      sku: 'TEST-T06-OIL-25G',
      productName: 'Test Oil',
      variantOrSize: '25g',
      sellingPrice: 100,
      packWeightValue: 25,
      packWeightUnit: 'G',
    });
    productId = body<{ id: string }>(p).id;
    for (const [key, num] of [
      ['A', 'T06-LOT-A'],
      ['B', 'T06-LOT-B'],
    ] as const) {
      const b = await api().post('/batches').set(as(owner)).send({
        productId,
        batchNumber: num,
        expiryDate: '2032-12-31',
        plannedQuantity: 50,
        batchOwnerId: ownerId,
      });
      const id = body<{ id: string }>(b).id;
      await api().post('/inventory/stock-movements').set(as(owner)).send({
        batchId: id,
        productId,
        movementType: 'IN',
        quantity: 50,
        note: 'opening stock (test)',
      });
      if (key === 'A') lotA = id;
      else lotB = id;
    }
  });

  afterAll(async () => {
    if (process.env.TASK06_API_LOG) {
      await fs.writeFile(
        process.env.TASK06_API_LOG,
        `# TASK-06 API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | METHOD path | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('E1 two venues on the same date; same date + venue → 409', async () => {
    const a = await call(
      'E1',
      'POST market-days 2031-05-01 Baner',
      201,
      newDay('2031-05-01', 'Baner'),
    );
    const b = await call(
      'E1',
      'POST market-days 2031-05-01 Aundh',
      201,
      newDay('2031-05-01', 'Aundh'),
    );
    const c = await call(
      'E1',
      'POST market-days 2031-05-01 " Baner " (duplicate)',
      409,
      newDay('2031-05-01', ' Baner '),
    );
    expect([a.status, b.status, c.status]).toEqual([201, 201, 409]);
    expect(body<{ venue: string }>(a).venue).toBe('Baner');
  });

  it('E2 status rules', async () => {
    const d = body<{ id: string }>(await newDay('2031-05-02', 'Baner')).id;
    const steps: [string, string, string, number][] = [
      ['DRAFT→CLOSED (skip)', owner, 'CLOSED', 409],
      ['DRAFT→LOCKED (staff)', staff, 'LOCKED', 200],
      ['LOCKED→DRAFT (staff)', staff, 'DRAFT', 403],
      ['LOCKED→DRAFT (owner)', owner, 'DRAFT', 200],
      ['DRAFT→LOCKED again (staff)', staff, 'LOCKED', 200],
      ['LOCKED→CLOSED nothing sent (staff)', staff, 'CLOSED', 200],
      ['CLOSED→LOCKED (owner)', owner, 'LOCKED', 409],
      ['CLOSED→DRAFT (owner)', owner, 'DRAFT', 409],
    ];
    for (const [label, token, status, expected] of steps) {
      const r = await call(
        'E2',
        `PATCH status ${label}`,
        expected,
        setStatus(d, token, status),
      );
      expect(r.status).toBe(expected);
    }
    const audits = await prisma.auditLog.count({
      where: { entityType: 'MarketDay', entityId: d },
    });
    expect(audits).toBe(4);
    log.push(
      `| E2 | audit entries for the 4 successful status changes | 4 | 200 | ${audits} |`,
    );
  });

  it('E3 + E4 stage rules, then send 10 → sell 6 → gift/sample/damage → oversell refused → return → remaining 0', async () => {
    day.M = body<{ id: string }>(await newDay('2031-05-03', 'Baner')).id;
    await setStatus(day.M, staff, 'LOCKED');
    const pre = await call(
      'E3',
      'POST /farmer-market/orders PRE_ORDER on LOCKED day',
      409,
      api().post('/farmer-market/orders').set(as(staff)).send({
        marketDayId: day.M,
        orderType: 'PRE_ORDER',
        customerName: 'Test Pre',
      }),
    );
    const wi = await call(
      'E3',
      'POST /farmer-market/orders WALK_IN on LOCKED day',
      201,
      api().post('/farmer-market/orders').set(as(staff)).send({
        marketDayId: day.M,
        orderType: 'WALK_IN',
        customerName: 'Test Walk',
      }),
    );
    const t = await call(
      'E3',
      'POST market-stocks 10 on LOCKED day',
      201,
      transfer(day.M, lotA, 10),
    );
    expect([pre.status, wi.status, t.status]).toEqual([409, 201, 201]);

    const start = 50;
    const s6 = await call('E4', 'walk-in sell 6', 201, walkIn(day.M, lotA, 6));
    const g = await call(
      'E4',
      'market GIFT 1',
      201,
      movement(day.M, lotA, 'GIFT', 1),
    );
    const sa = await call(
      'E4',
      'market SAMPLE 1',
      201,
      movement(day.M, lotA, 'SAMPLE', 1),
    );
    const dm = await call(
      'E4',
      'market DAMAGED 1',
      201,
      movement(day.M, lotA, 'DAMAGED', 1),
    );
    const over = await call(
      'E4',
      'walk-in sell 2 more (1 left)',
      400,
      walkIn(day.M, lotA, 2),
    );
    expect([s6.status, g.status, sa.status, dm.status, over.status]).toEqual([
      201, 201, 201, 201, 400,
    ]);
    expect(message(over)).toBe(
      'Only 1 left at this market for Test Oil 25g batch T06-LOT-A',
    );
    const ret = await call(
      'E4',
      'market RETURNED 1',
      201,
      movement(day.M, lotA, 'RETURNED', 1),
    );
    expect(ret.status).toBe(201);
    const l = (await lines(day.M)).find((x) => x.batchId === lotA)!;
    expect(l.remaining).toBe(0);
    expect(l.unaccounted).toBe(false);
    log.push(
      `| E4 | GET stock-lines after return | remaining 0 | 200 | remaining ${l.remaining} |`,
    );

    // E6 lot stock: start − 10 + 1, and Σ countsAgainstLot movements equals lot stock
    const stock = await lotStock(lotA);
    expect(stock).toBe(start - 10 + 1);
    const sign: Record<string, number> = {
      IN: 1,
      RETURN: 1,
      OUT: -1,
      DAMAGE: -1,
      GIFT: -1,
      SAMPLE: -1,
    };
    const moves = await prisma.stockMovement.findMany({
      where: { batchId: lotA },
    });
    const net = moves
      .filter(countsAgainstLot)
      .reduce(
        (s, m) => s + (sign[m.movementType] ?? 0) * Number(m.quantity),
        0,
      );
    expect(net).toBe(stock);
    log.push(
      `| E6 | lot A stock vs Σ countsAgainstLot movements | ${start - 10 + 1} = ${start - 10 + 1} | 200 | ${stock} = ${net} |`,
    );
  });

  it('E5 two parallel walk-ins of 6 with 10 sent → one 201, one 400', async () => {
    day.P = body<{ id: string }>(await newDay('2031-05-04', 'Baner')).id;
    expect((await transfer(day.P, lotB, 10)).status).toBe(201);
    await setStatus(day.P, staff, 'LOCKED');
    const [a, b] = await Promise.all([
      walkIn(day.P, lotB, 6),
      walkIn(day.P, lotB, 6),
    ]);
    log.push(
      `| E5 | 2 × walk-in 6 in parallel (10 sent) | one 201 + one 400 | ${a.status}, ${b.status} | ${[
        a,
        b,
      ]
        .filter((x) => x.status === 400)
        .map(message)
        .join('')} |`,
    );
    expect([a.status, b.status].sort()).toEqual([201, 400]);
    const l = (await lines(day.P)).find((x) => x.batchId === lotB)!;
    expect(l.remaining).toBe(4);
  });

  it('E7 walk-in with phone links the existing customer; PENDING shows in pending-payments?marketDayId and in the customer dues', async () => {
    const c = await api()
      .post('/customers')
      .set(as(owner))
      .send({ customerName: 'Test Walk Customer', phone: '9000000061' });
    const customerId = body<{ id: string }>(c).id;
    day.W = body<{ id: string }>(await newDay('2031-05-05', 'Baner')).id;
    await transfer(day.W, lotB, 5);
    await setStatus(day.W, staff, 'LOCKED');
    const w = await call(
      'E7',
      'walk-in 1 PENDING ₹100 with phone',
      201,
      walkIn(day.W, lotB, 1, {
        customerName: 'Test Walk Customer',
        customerPhone: '+91 90000 00061',
        payment: { status: 'PENDING', pendingAmount: 100 },
      }),
    );
    expect(w.status).toBe(201);
    expect(body<{ order: { customerId: string } }>(w).order.customerId).toBe(
      customerId,
    );

    const pend = await call(
      'E7',
      'GET /sales/pending-payments?marketDayId=W',
      200,
      api()
        .get('/sales/pending-payments')
        .query({ marketDayId: day.W })
        .set(as(owner)),
    );
    const pendData = body<{ count: number; totalPendingAmount: number }>(pend);
    expect(pendData).toMatchObject({ count: 1, totalPendingAmount: 100 });
    const other = body<{ count: number }>(
      await api()
        .get('/sales/pending-payments')
        .query({ marketDayId: day.P })
        .set(as(owner)),
    );
    expect(other.count).toBe(0);
    const prof = await api()
      .get(`/customers/${customerId}/profile`)
      .set(as(owner));
    const dues = body<{ summary: { liveDues: number } }>(prof).summary.liveDues;
    expect(dues).toBe(100);
    log.push(
      `| E7 | pending for day W / day P; customer liveDues | 1 (₹100) / 0; ₹100 | 200 | ${pendData.count} (₹${pendData.totalPendingAmount}) / ${other.count}; ₹${dues} |`,
    );
  });

  it('E8 close with remaining ≠ 0: Staff 409, Owner without note 400, Owner with note ok + audit; CSV lists the line; then nothing in CLOSED', async () => {
    const s = await call(
      'E8',
      'PATCH W → CLOSED (staff, 4 unaccounted)',
      409,
      setStatus(day.W, staff, 'CLOSED'),
    );
    expect(s.status).toBe(409);
    expect(message(s)).toContain('T06-LOT-B: 4 unaccounted');
    const n = await call(
      'E8',
      'PATCH W → CLOSED (owner, no note)',
      400,
      setStatus(day.W, owner, 'CLOSED'),
    );
    expect(n.status).toBe(400);
    const ok = await call(
      'E8',
      'PATCH W → CLOSED (owner, note)',
      200,
      setStatus(
        day.W,
        owner,
        'CLOSED',
        '4 packs left in the van, counted next morning',
      ),
    );
    expect(ok.status).toBe(200);
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: {
        entityType: 'MarketDay',
        entityId: day.W,
        action: 'market-day.status',
        after: { path: ['status'], equals: 'CLOSED' },
      },
    });
    expect(audit.after).toMatchObject({
      note: '4 packs left in the van, counted next morning',
    });

    const csv = await call(
      'E8',
      'GET /reports/export/day-close/W/csv',
      200,
      api().get(`/reports/export/day-close/${day.W}/csv`).set(as(owner)),
    );
    expect(csv.text).toMatch(/T06-LOT-B,5,1,1,0,0,0,0,4,UNACCOUNTED/);

    const order = await prisma.farmerMarketOrder.findFirstOrThrow({
      where: { marketDayId: day.W },
    });
    const closed = [
      ['walk-in on CLOSED', () => walkIn(day.W, lotB, 1)],
      ['market-stocks on CLOSED', () => transfer(day.W, lotB, 1)],
      ['market-movements on CLOSED', () => movement(day.W, lotB, 'GIFT', 1)],
      [
        'POST /farmer-market/orders WALK_IN on CLOSED',
        () =>
          api().post('/farmer-market/orders').set(as(staff)).send({
            marketDayId: day.W,
            orderType: 'WALK_IN',
            customerName: 'x',
          }),
      ],
      [
        'POST /sales FARMER_MARKET on CLOSED',
        () =>
          api().post('/sales').set(as(owner)).send({
            source: 'FARMER_MARKET',
            farmerMarketOrderId: order.id,
            productId,
            batchId: lotB,
            quantity: 1,
            paymentStatus: 'PAID',
          }),
      ],
    ] as const;
    // Requests are created lazily: supertest opens one short-lived listener per request.
    for (const [label, req] of closed) {
      const r = await call('E3', label, 409, req());
      expect(r.status).toBe(409);
    }
  });

  it('E9 pre-order import from a synthetic form export', async () => {
    day.F = body<{ id: string }>(await newDay('2031-05-06', 'Baner')).id;
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bhini-t06-'));
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Form Responses 1');
    const ts = (h: number) => new Date(Date.UTC(2031, 4, 1, h, 0, 0));
    [
      [
        'Timestamp',
        'Name',
        'Contact Number',
        'Pick-Up Point',
        '[Test Oil 25g: ₹100]',
        '[Mystery Balm: ₹80]',
      ],
      [ts(8), 'Test Pre One', 9000000071, 'Point A', 2, null],
      [ts(9), 'Test Pre Two', null, 'Point B', 1, null],
      [ts(10), 'Test Pre Three', 9000000073, 'Point A', null, 1],
    ].forEach((v, i) => {
      ws.getRow(i + 1).values = v;
    });
    await wb.xlsx.writeFile(path.join(dir, 'Synthetic Pre-order Form.xlsx'));
    const count = () =>
      prisma.farmerMarketOrder.count({ where: { marketDayId: day.F } });

    const preview = await runPreorderImport({
      prisma,
      dir,
      marketDayId: day.F,
      mode: 'preview',
      userId: ownerId,
    });
    expect(await count()).toBe(0);
    expect(preview).toMatchObject({
      rowsRead: 3,
      ordersNew: 2,
      itemsNew: 2,
      rowsWithoutItems: 1,
      matchedColumns: 1,
    });
    expect(preview.unmatchedColumns).toEqual([
      'Synthetic Pre-order Form.xlsx: [Mystery Balm: ₹80]',
    ]);

    const commit = await runPreorderImport({
      prisma,
      dir,
      marketDayId: day.F,
      mode: 'commit',
      userId: ownerId,
    });
    expect(commit).toMatchObject({ ordersNew: 2, itemsNew: 2 });
    expect(await count()).toBe(2);
    expect(
      await prisma.farmerMarketOrderItem.count({
        where: { order: { marketDayId: day.F } },
      }),
    ).toBe(2);
    const linked = await prisma.farmerMarketOrder.count({
      where: { marketDayId: day.F, customerId: { not: null } },
    });
    expect(linked).toBe(1);

    const again = await runPreorderImport({
      prisma,
      dir,
      marketDayId: day.F,
      mode: 'commit',
      userId: ownerId,
    });
    expect(again).toMatchObject({ ordersNew: 0, ordersAlreadyImported: 2 });
    expect(await count()).toBe(2);

    await setStatus(day.F, staff, 'LOCKED');
    await expect(
      runPreorderImport({
        prisma,
        dir,
        marketDayId: day.F,
        mode: 'commit',
        userId: ownerId,
      }),
    ).rejects.toThrow('only be imported into a DRAFT market day');
    log.push(
      `| E9 | pre-order import preview / commit / re-run / LOCKED | 0 rows; 2 orders + 2 items; 0 new; refused | — | preview ${preview.ordersNew} planned (DB 0); commit ${commit.ordersNew}/${commit.itemsNew}; re-run ${again.ordersNew} new; LOCKED refused; unmatched 1 |`,
    );
    await fs.rm(dir, { recursive: true, force: true });
  });
});
