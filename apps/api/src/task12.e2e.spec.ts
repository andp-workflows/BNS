import { ChildProcess, spawn, spawnSync } from 'child_process';
import { existsSync, mkdtempSync, promises as fs, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { countsAgainstLot } from './farmer-market/market-stock';
import { packLinesFrom } from './packaging/pack-lines.testing';

/**
 * TASK-12 Production readiness (BRD v1.2 §16). Gated by TASK12_E2E=1 on a
 * disposable DATABASE_URL. Synthetic data only. E1/E2 start the built API
 * (dist/main.js, run `nest build` first); E5 needs pg_dump / pg_restore on PATH.
 */
const describeDatabase =
  process.env.TASK12_E2E === '1' ? describe : describe.skip;

jest.setTimeout(300_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => {
  const m = (r.body as { message?: unknown }).message;
  return Array.isArray(m) ? m.join('; ') : typeof m === 'string' ? m : '';
};
const API_DIR = resolve(__dirname, '..');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Summary {
  rows: { key: string; counts: Record<string, number>; total: number }[];
  totals: { total: number };
}

describeDatabase('TASK-12 Production readiness (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  const id: Record<string, string> = {};

  const api = (a: INestApplication<App> = app) => request(a.getHttpServer());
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

  async function makeApp() {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const a = moduleRef.createNestApplication<INestApplication<App>>();
    a.useGlobalFilters(new HttpExceptionFilter());
    a.useGlobalInterceptors(new ResponseInterceptor());
    a.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await a.init();
    return a;
  }
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }

  /** Starts dist/main.js outside the repo folder (no .env), env given explicitly. */
  function startBuilt(port: number, extra: Record<string, string | undefined>) {
    const env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port) };
    delete env.CORS_ORIGINS;
    delete env.SWAGGER_ENABLED;
    for (const [k, v] of Object.entries(extra)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
    const child = spawn(process.execPath, [join(API_DIR, 'dist', 'main.js')], {
      cwd: mkdtempSync(join(tmpdir(), 'bhini-t12-')),
      env,
    });
    let out = '';
    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
    child.stderr.on('data', (d: Buffer) => (out += d.toString()));
    const exited = new Promise<number | null>((r) =>
      child.on('exit', (code) => r(code)),
    );
    return { child, exited, output: () => out };
  }
  async function waitUp(port: number, child: ChildProcess) {
    for (let i = 0; i < 120; i++) {
      if (child.exitCode !== null) return false;
      try {
        const r = await fetch(`http://127.0.0.1:${port}/health`);
        if (r.status === 200) return true;
      } catch {
        /* not listening yet */
      }
      await sleep(250);
    }
    return false;
  }
  const stop = async (s: ReturnType<typeof startBuilt>) => {
    if (s.child.exitCode === null) s.child.kill();
    await s.exited;
  };

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 12 Owner',
        email: 'task12-owner@example.com',
        password: await bcrypt.hash(password, 10),
        role: 'ADMIN',
      },
    });
    id.owner = o.id;
    app = await makeApp();
    owner = await login('task12-owner@example.com');
    const u = await api().post('/users').set(as(owner)).send({
      fullName: 'Task 12 Staff',
      email: 'task12-staff@example.com',
      password,
    });
    id.staff = body<{ id: string }>(u).id;
    staff = await login('task12-staff@example.com');
  });

  afterAll(async () => {
    if (process.env.TASK12_API_LOG) {
      await fs.writeFile(
        process.env.TASK12_API_LOG,
        `# TASK-12 API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | check | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('E1 production without CORS_ORIGINS refuses to start; with it, starts', async () => {
    expect(existsSync(join(API_DIR, 'dist', 'main.js'))).toBe(true);
    const bad = startBuilt(4121, { NODE_ENV: 'production' });
    const code = await Promise.race([bad.exited, sleep(60_000).then(() => -1)]);
    await stop(bad);
    expect(code).not.toBe(0);
    expect(code).not.toBe(-1);
    expect(bad.output()).toContain('"CORS_ORIGINS" is required');
    note(
      'E1',
      'NODE_ENV=production, no CORS_ORIGINS',
      'exit ≠ 0, "CORS_ORIGINS" is required',
      `exit ${code}; ${/"CORS_ORIGINS" is required/.test(bad.output()) ? '"CORS_ORIGINS" is required' : bad.output().slice(0, 120)}`,
    );

    const good = startBuilt(4122, {
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://ops.example.test, http://localhost:5000',
    });
    const up = await waitUp(4122, good.child);
    let cors = '';
    if (up) {
      const pre = await fetch('http://127.0.0.1:4122/health', {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://ops.example.test',
          'Access-Control-Request-Method': 'GET',
        },
      });
      cors = pre.headers.get('access-control-allow-origin') ?? '';
      const other = await fetch('http://127.0.0.1:4122/health', {
        headers: { Origin: 'https://evil.example.test' },
      });
      cors += ` / other origin: ${other.headers.get('access-control-allow-origin') ?? 'none'}`;
    }
    await stop(good);
    expect(up).toBe(true);
    expect(cors).toBe('https://ops.example.test / other origin: none');
    note(
      'E1',
      'NODE_ENV=production + CORS_ORIGINS (2 origins)',
      'starts; GET /health 200; listed origin allowed, other not',
      `${up ? 'started, /health 200' : 'did not start'}; allow-origin ${cors}`,
    );
  });

  it('E2 Swagger: production → /api/docs 404; SWAGGER_ENABLED=true → 200', async () => {
    const results: string[] = [];
    for (const [port, extra, expected] of [
      [4123, {}, 404],
      [4124, { SWAGGER_ENABLED: 'true' }, 200],
    ] as const) {
      const s = startBuilt(port, {
        NODE_ENV: 'production',
        CORS_ORIGINS: 'http://localhost:5000',
        ...extra,
      });
      const up = await waitUp(port, s.child);
      const st = up
        ? (await fetch(`http://127.0.0.1:${port}/api/docs`)).status
        : -1;
      const line = s.output().match(/Swagger Docs: \S+/)?.[0] ?? '';
      await stop(s);
      results.push(`${st} (${line})`);
      expect(st).toBe(expected);
      expect(line).toBe(
        expected === 200
          ? `Swagger Docs: http://localhost:${port}/api/docs`
          : 'Swagger Docs: disabled',
      );
    }
    note(
      'E2',
      'production / production + SWAGGER_ENABLED=true',
      '404 (log "disabled") / 200 (log URL)',
      results.join(' / '),
    );
  });

  // ---------- E6 golden path ----------
  const P: Record<string, string> = {};
  const lot: Record<string, string> = {};
  let marker = '';

  it('E6a product → bulk 10000 g → pack 3 sizes → raw-material ref', async () => {
    await sleep(20);
    marker = new Date().toISOString();
    await sleep(20);
    for (const [k, size, price, w] of [
      ['g25', '25g', 100, 25],
      ['g50', '50g', 180, 50],
      ['g100', '100g', 300, 100],
    ] as const) {
      const p = await call(
        'E6',
        `POST /products Test Oil ${size}`,
        201,
        api()
          .post('/products')
          .set(as(owner))
          .send({
            sku: `TEST-T12-OIL-${size.toUpperCase()}`,
            productName: 'Test Oil',
            variantOrSize: size,
            sellingPrice: price,
            packWeightValue: w,
            packWeightUnit: 'G',
          }),
      );
      P[k] = body<{ id: string }>(p).id;
    }
    const bulk = await call(
      'E6',
      'POST /bulk-batches 10000 g',
      201,
      api().post('/bulk-batches').set(as(owner)).send({
        code: 'TO-T12',
        formulationName: 'Test Oil',
        unit: 'G',
        manufacturedQuantity: 10000,
        manufacturedAt: '2026-11-01',
        expiryDate: '2032-12-31',
      }),
    );
    id.bulk = body<{ id: string }>(bulk).id;
    await call(
      'E6',
      'POST /bulk-batches/:id/pack 40×25g + 10×50g + 10×100g (Staff)',
      201,
      api()
        .post(`/bulk-batches/${id.bulk}/pack`)
        .set(as(staff))
        .send({
          lines: [
            { productId: P.g25, units: 40 },
            { productId: P.g50, units: 10 },
            { productId: P.g100, units: 10 },
          ],
        }),
    );
    const detail = body<{ summary: { unpacked: number } }>(
      await api().get(`/bulk-batches/${id.bulk}`).set(as(owner)),
    );
    expect(detail.summary.unpacked).toBe(7500);
    for (const b of await prisma.batch.findMany({
      where: { bulkBatchId: id.bulk },
    }))
      lot[Object.keys(P).find((k) => P[k] === b.productId)!] = b.id;
    expect(Object.keys(lot).sort()).toEqual(['g100', 'g25', 'g50']);
    await call(
      'E6',
      'POST /raw-material-references on the bulk batch (Staff)',
      201,
      api().post('/raw-material-references').set(as(staff)).send({
        bulkBatchId: id.bulk,
        materialName: 'Coconut oil',
        quantity: 2,
        unit: 'kg',
      }),
    );
    note(
      'E6',
      'bulk unpacked after packing 2500 g',
      '7500',
      `${detail.summary.unpacked}`,
    );
  });

  it('E6b market day → transfer → lock → walk-ins → gift → return → close → collect', async () => {
    const c = await api()
      .post('/customers')
      .set(as(owner))
      .send({ customerName: 'Test Golden Customer', phone: '9000000121' });
    id.customer = body<{ id: string }>(c).id;
    const d = await call(
      'E6',
      'POST market-days (venue)',
      201,
      api()
        .post('/farmer-market/market-days')
        .set(as(owner))
        .send({ marketDate: '2031-08-01', venue: 'Test Venue' }),
    );
    id.day = body<{ id: string }>(d).id;
    await call(
      'E6',
      'POST market-stocks 10 × 25g',
      201,
      api().post('/farmer-market/market-stocks').set(as(owner)).send({
        marketDayId: id.day,
        productId: P.g25,
        batchId: lot.g25,
        quantitySent: 10,
      }),
    );
    const status = (s: string) =>
      api()
        .patch(`/farmer-market/market-days/${id.day}/status`)
        .set(as(staff))
        .send({ status: s });
    await call('E6', 'PATCH market day LOCKED (Staff)', 200, status('LOCKED'));
    const walkIn = (qty: number, payment: object, extra: object = {}) =>
      api()
        .post(`/farmer-market/market-days/${id.day}/walk-in`)
        .set(as(staff))
        .send({
          lines: [{ productId: P.g25, batchId: lot.g25, quantity: qty }],
          payment,
          ...extra,
        });
    const pending = await call(
      'E6',
      'walk-in 2 PENDING ₹200 (with phone)',
      201,
      walkIn(
        2,
        { status: 'PENDING', pendingAmount: 200 },
        { customerName: 'Test Golden Customer', customerPhone: '9000000121' },
      ),
    );
    id.pendingSale = body<{ sales: { id: string }[] }>(pending).sales[0].id;
    await call(
      'E6',
      'walk-in 3 PAID cash',
      201,
      walkIn(3, { status: 'PAID', mode: 'CASH' }),
    );
    const move = (movementType: string, quantity: number) =>
      api().post('/farmer-market/market-movements').set(as(staff)).send({
        marketDayId: id.day,
        productId: P.g25,
        batchId: lot.g25,
        movementType,
        quantity,
      });
    await call('E6', 'market GIFT 1', 201, move('GIFT', 1));
    await call('E6', 'market RETURNED 4 (the rest)', 201, move('RETURNED', 4));
    await call('E6', 'PATCH market day CLOSED (Staff)', 200, status('CLOSED'));
    const lines = body<{ remaining: number; unaccounted: boolean }[]>(
      await api()
        .get(`/farmer-market/market-days/${id.day}/stock-lines`)
        .set(as(owner)),
    );
    expect(lines.filter((l) => l.unaccounted).length).toBe(0);
    const marketDue = async () =>
      body<{ totalDue: number }>(
        await api()
          .get('/payments/dues')
          .query({ marketDayId: id.day })
          .set(as(owner)),
      ).totalDue;
    const before = await marketDue();
    expect(before).toBe(200);
    await call(
      'E6',
      'PATCH /sales/:id/payment collect ₹200 (Staff)',
      200,
      api()
        .patch(`/sales/${id.pendingSale}/payment`)
        .set(as(staff))
        .send({ amountReceived: 200, mode: 'CASH' }),
    );
    const after = await marketDue();
    expect(after).toBe(0);
    note(
      'E6',
      'market: unaccounted lines at close / market due before → after collect',
      '0 / 200 → 0',
      `${lines.filter((l) => l.unaccounted).length} / ${before} → ${after}`,
    );
  });

  const order = async (
    orderType: 'DIRECT' | 'WEBSITE',
    productId: string,
    quantity: number,
  ) => {
    const r = await call(
      'E6',
      `POST /orders ${orderType} ${quantity} item(s)`,
      201,
      api()
        .post('/orders')
        .set(as(staff))
        .send({
          customerId: id.customer,
          orderType,
          items: [{ productId, quantity }],
        }),
    );
    return body<{ id: string }>(r).id;
  };
  const orderStatus = (orderId: string, s: string) =>
    api().patch(`/orders/${orderId}/status`).set(as(staff)).send({ status: s });
  const pay = (orderId: string, amount: number) =>
    api()
      .post('/payments')
      .set(as(staff))
      .send({ orderId, mode: 'CASH', amount });
  async function packReady(orderId: string) {
    const pk = await call(
      'E6',
      'POST /packagings',
      201,
      api().post('/packagings').set(as(staff)).send({ orderId }),
    );
    await call(
      'E6',
      'PATCH packaging PACKED',
      200,
      api()
        .patch(`/packagings/${body<{ id: string }>(pk).id}/status`)
        .set(as(staff))
        .send({
          status: 'PACKED',
          lines: packLinesFrom(
            await api()
              .get(`/packagings/${body<{ id: string }>(pk).id}/batch-options`)
              .set(as(staff)),
          ),
        }),
    );
    const d = await call(
      'E6',
      'POST /dispatches',
      201,
      api().post('/dispatches').set(as(staff)).send({ orderId }),
    );
    const dispatchId = body<{ id: string }>(d).id;
    await call(
      'E6',
      'PATCH dispatch READY',
      200,
      dispatchTo(dispatchId, 'READY'),
    );
    return dispatchId;
  }
  const dispatchTo = (dispatchId: string, s: string) =>
    api()
      .patch(`/dispatches/${dispatchId}/status`)
      .set(as(staff))
      .send({ status: s });

  it('E6c DIRECT order → part payment → invoice → pack → dispatch → deliver', async () => {
    id.direct = await order('DIRECT', P.g50, 2); // 2 × ₹180 = ₹360
    await call('E6', 'POST /payments ₹100 (part)', 201, pay(id.direct, 100));
    await call(
      'E6',
      'PATCH order CONFIRMED',
      200,
      orderStatus(id.direct, 'CONFIRMED'),
    );
    await call(
      'E6',
      'POST /invoices',
      201,
      api().post('/invoices').set(as(staff)).send({ orderId: id.direct }),
    );
    const dId = await packReady(id.direct);
    await call(
      'E6',
      'PATCH dispatch DISPATCHED (DIRECT, part paid)',
      200,
      dispatchTo(dId, 'DISPATCHED'),
    );
    await call(
      'E6',
      'PATCH dispatch DELIVERED',
      200,
      dispatchTo(dId, 'DELIVERED'),
    );
    const o = body<{ status: string; due: number; paymentStatus: string }>(
      await api().get(`/orders/${id.direct}`).set(as(staff)),
    );
    expect([o.status, o.paymentStatus, o.due]).toEqual([
      'DELIVERED',
      'PARTIAL',
      260,
    ]);
    note(
      'E6',
      'DIRECT order status / payment / due',
      'DELIVERED / PARTIAL / 260',
      `${o.status} / ${o.paymentStatus} / ${o.due}`,
    );
  });

  it('E6d WEBSITE order unpaid → dispatch 409 → pay → dispatch ok', async () => {
    id.web = await order('WEBSITE', P.g100, 1); // ₹300
    await call(
      'E6',
      'PATCH order CONFIRMED',
      200,
      orderStatus(id.web, 'CONFIRMED'),
    );
    const dId = await packReady(id.web);
    const blocked = await call(
      'E6',
      'PATCH dispatch DISPATCHED (WEBSITE unpaid)',
      409,
      dispatchTo(dId, 'DISPATCHED'),
    );
    expect(message(blocked)).toBe(
      'Website orders must be paid before dispatch: record the payment first',
    );
    await call('E6', 'POST /payments ₹300 (full)', 201, pay(id.web, 300));
    await call(
      'E6',
      'PATCH dispatch DISPATCHED (WEBSITE paid)',
      200,
      dispatchTo(dId, 'DISPATCHED'),
    );
  });

  it('E6e end state: lot stock = Σ movements; dues; dashboard sources; employee summary', async () => {
    // Lot stock = Σ countsAgainstLot movements, for every lot of the 3 products.
    const sign: Record<string, number> = {
      IN: 1,
      RETURN: 1,
      OUT: -1,
      DAMAGE: -1,
      GIFT: -1,
      SAMPLE: -1,
    };
    const stock: string[] = [];
    for (const k of ['g25', 'g50', 'g100']) {
      const b = await prisma.batch.findUniqueOrThrow({ where: { id: lot[k] } });
      const moves = await prisma.stockMovement.findMany({
        where: { batchId: lot[k] },
      });
      const net = moves
        .filter(countsAgainstLot)
        .reduce(
          (s, m) => s + (sign[m.movementType] ?? 0) * Number(m.quantity),
          0,
        );
      expect(Number(b.currentQuantity)).toBe(net);
      stock.push(`${k} ${Number(b.currentQuantity)} = ${net}`);
    }
    // TASK-13 WP-A: packing the DIRECT (2 × 50 g) and WEBSITE (1 × 100 g)
    // orders now takes their stock out: 25 g 40−10+4, 50 g 10−2, 100 g 10−1.
    const left = async (k: string) =>
      Number(
        (await prisma.batch.findUniqueOrThrow({ where: { id: lot[k] } }))
          .currentQuantity,
      );
    expect([await left('g25'), await left('g50'), await left('g100')]).toEqual([
      34, 8, 9,
    ]);
    note(
      'E6',
      'lot stock = Σ countsAgainstLot movements (orders now packed out of stock: 34 / 8 / 9)',
      'equal per lot',
      stock.join('; '),
    );

    // Dues: only the open part payment.
    const dues = body<{
      totalDue: number;
      rows: { id: string; due: number }[];
    }>(await api().get('/payments/dues').set(as(owner)));
    expect(dues.totalDue).toBe(260);
    expect(dues.rows.map((r) => [r.id, r.due])).toEqual([[id.direct, 260]]);
    note(
      'E6',
      'dues',
      'total 260, one row (the DIRECT order)',
      `total ${dues.totalDue}, ${dues.rows.length} row(s)`,
    );

    // Dashboard figures = their source APIs (the dashboard reads these endpoints).
    const dispatches = body<{ status: string }[]>(
      await api().get('/dispatches').set(as(owner)),
    );
    const dc = (s: string) => dispatches.filter((d) => d.status === s).length;
    expect([
      dc('PENDING'),
      dc('READY'),
      dc('DISPATCHED'),
      dc('DELIVERED'),
    ]).toEqual([0, 0, 1, 1]);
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
    const market = [
      s('sent'),
      s('sold'),
      s('gift'),
      s('returned'),
      lines.filter((l) => l.unaccounted).length,
    ];
    expect(market).toEqual([10, 5, 1, 4, 0]);
    const db = await prisma.stockMovement.groupBy({
      by: ['movementType'],
      where: { marketDayId: id.day },
      _sum: { quantity: true },
    });
    const dbq = (t: string) =>
      Number(db.find((g) => g.movementType === t)?._sum.quantity ?? 0);
    // OUT on the market day = the transfer (sent); sold lines are Sales.
    expect([dbq('OUT'), dbq('GIFT'), dbq('RETURN')]).toEqual([10, 1, 4]);
    const marketDays = body<{ id: string; status: string }[]>(
      await api().get('/farmer-market/market-days').set(as(owner)),
    );
    expect(marketDays.find((m) => m.id === id.day)?.status).toBe('CLOSED');
    note(
      'E6',
      'dashboard sources: dispatch P/R/D/Del; market sent/sold/gift/returned/unaccounted',
      '0/0/1/1; 10/5/1/4/0 (movements OUT 10 = sent, GIFT 1, RETURN 4)',
      `${[dc('PENDING'), dc('READY'), dc('DISPATCHED'), dc('DELIVERED')].join('/')}; ${market.join('/')} (movements OUT ${dbq('OUT')}, GIFT ${dbq('GIFT')}, RETURN ${dbq('RETURN')})`,
    );

    // Employee summary since the golden path started.
    const sum = body<Summary>(
      await api()
        .get('/reports/incentive-summary')
        .query({ groupBy: 'employee', from: marker })
        .set(as(owner)),
    );
    const nz = (key: string) =>
      Object.fromEntries(
        Object.entries(
          sum.rows.find((r) => r.key === key)?.counts ?? {},
        ).filter(([, v]) => v),
      );
    note('E6', 'employee summary Staff', '', JSON.stringify(nz(id.staff)));
    note('E6', 'employee summary Owner', '', JSON.stringify(nz(id.owner)));
    expect(nz(id.staff)).toEqual(EXPECTED_STAFF);
    expect(nz(id.owner)).toEqual(EXPECTED_OWNER);
  });

  it('E5 backup:db → dump created; pg_restore into a new DB → equal row counts; retention keeps newest N', async () => {
    const url = new URL(process.env.DATABASE_URL!);
    const db = url.pathname.slice(1);
    const dir = mkdtempSync(join(tmpdir(), 'bhini-t12-backup-'));
    const prefix = `bhini_${db}_`;
    for (const f of [
      `${prefix}20200101_0000.dump`,
      `${prefix}20200102_0000.dump`,
      'other.dump',
    ])
      await fs.writeFile(join(dir, f), 'old');
    const run = spawnSync(
      process.execPath,
      [require.resolve('ts-node/dist/bin.js'), 'scripts/backup.ts'],
      {
        cwd: API_DIR,
        env: { ...process.env, BACKUP_DIR: dir, BACKUP_KEEP: '2' },
        encoding: 'utf8',
      },
    );
    const out = `${run.stdout}${run.stderr}`;
    expect(run.status).toBe(0);
    expect(out).not.toContain(decodeURIComponent(url.password));
    const files = readdirSync(dir).sort();
    const dump = files.find(
      (f) => /^bhini_.+_\d{8}_\d{4}\.dump$/.test(f) && !f.includes('2020'),
    );
    expect(dump).toBeDefined();
    expect(files).toEqual(
      [`${prefix}20200102_0000.dump`, dump, 'other.dump'].sort(),
    );
    note(
      'E5',
      'backup:db with BACKUP_KEEP=2 (2 old dumps + 1 unrelated file present)',
      'exit 0; new dump + newest old kept; oldest removed; other file untouched; no password in output',
      `exit ${run.status}; files: ${files.map((f) => f.replace(db, '<db>')).join(', ')}; password in output: ${out.includes(decodeURIComponent(url.password)) ? 'YES' : 'no'}`,
    );

    // Restore into a NEW database, compare row counts per table.
    const target = `${db}_restore`;
    await prisma.$executeRawUnsafe(
      `DROP DATABASE IF EXISTS "${target}" WITH (FORCE)`,
    );
    await prisma.$executeRawUnsafe(`CREATE DATABASE "${target}"`);
    const pgEnv = {
      ...process.env,
      PGHOST: url.hostname,
      PGPORT: url.port || '5432',
      PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password),
    };
    const restore = spawnSync(
      'pg_restore',
      ['--no-owner', '-d', target, join(dir, dump!)],
      { env: pgEnv, encoding: 'utf8' },
    );
    expect(restore.status).toBe(0);
    const restoredUrl = new URL(url.toString());
    restoredUrl.pathname = `/${target}`;
    const restored = new PrismaClient({
      datasourceUrl: restoredUrl.toString(),
    });
    const tables = await prisma.$queryRawUnsafe<{ t: string }[]>(
      `SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`,
    );
    const diffs: string[] = [];
    let rows = 0;
    for (const { t } of tables) {
      const q = `SELECT count(*)::int AS n FROM "${t}"`;
      const [a] = await prisma.$queryRawUnsafe<{ n: number }[]>(q);
      const [b] = await restored.$queryRawUnsafe<{ n: number }[]>(q);
      rows += a.n;
      if (a.n !== b.n) diffs.push(`${t} ${a.n}≠${b.n}`);
    }
    await restored.$disconnect();
    await prisma.$executeRawUnsafe(
      `DROP DATABASE IF EXISTS "${target}" WITH (FORCE)`,
    );
    expect(diffs).toEqual([]);
    note(
      'E5',
      'pg_restore into a new DB; row counts per table',
      `${tables.length} tables equal`,
      `${tables.length} tables, ${rows} rows, differences: ${diffs.length ? diffs.join(', ') : 'none'}`,
    );
  });

  it('E3 login throttle: 11th attempt in a minute → 429; normal use unaffected', async () => {
    const fresh = await makeApp(); // its own throttle counters
    try {
      const codes: number[] = [];
      for (let i = 0; i < 11; i++) {
        const r = await api(fresh).post('/auth/login').send({
          email: 'task12-staff@example.com',
          password: 'wrong-password-1A',
        });
        codes.push(r.status);
      }
      expect(codes.slice(0, 10).every((c) => c === 401)).toBe(true);
      expect(codes[10]).toBe(429);
      const me = await api(fresh).get('/users/me').set(as(staff));
      const products = await api(fresh).get('/products').set(as(staff));
      expect([me.status, products.status]).toEqual([200, 200]);
      note(
        'E3',
        '11 × POST /auth/login (wrong password) from one IP; then GET /users/me + /products with a token',
        '10 × 401, then 429; 200 200',
        `${codes.slice(0, 10).filter((c) => c === 401).length} × 401, then ${codes[10]}; ${me.status} ${products.status}`,
      );
    } finally {
      await fresh.close();
    }
  });
});

/** Set from the actions in E6a–E6d (see the API log). */
// Staff: 1 RM ref; 3 pack lines; 2 walk-ins + gift + return; collect + 2 order payments; 2 orders packed.
const EXPECTED_STAFF: Record<string, number> = {
  RAW_MATERIAL_REF: 1,
  PACKING: 3,
  MARKET_ENTRY: 4,
  PAYMENT_UPDATE: 3,
  ORDER_PACKED: 2,
};
// Owner: the bulk batch; the transfer to the market.
const EXPECTED_OWNER: Record<string, number> = {
  BATCH_CREATED: 1,
  MARKET_ENTRY: 1,
};
