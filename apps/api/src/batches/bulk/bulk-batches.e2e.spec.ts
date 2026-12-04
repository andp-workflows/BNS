import { spawnSync } from 'child_process';
import { writeFileSync } from 'fs';
import path from 'path';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from '../../app.module';
import { countsAgainstLot } from '../../farmer-market/market-stock';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { ResponseInterceptor } from '../../common/interceptors/response.interceptor';

/**
 * TASK-03 e2e: product master + bulk batches / packing. Gated by TASK03_E2E=1,
 * runs against a disposable DATABASE_URL. Synthetic products only.
 * When TASK03_API_LOG is set, every HTTP status is written there as a markdown table.
 */
const describeDatabase =
  process.env.TASK03_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => {
  const m = (r.body as { message?: unknown }).message;
  return typeof m === 'string' ? m : JSON.stringify(m ?? '');
};

describeDatabase('TASK-03 product master + bulk batches (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let ownerId: string;
  let staffId: string;
  const p: Record<string, string> = {};
  let bulkId: string;
  let child: Record<string, string> = {};

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });

  async function call(
    id: string,
    label: string,
    expected: number,
    req: request.Test,
  ): Promise<Res> {
    const res = await req;
    log.push(
      `| ${id} | ${label} | ${expected} | ${res.status} | ${res.status >= 400 ? message(res).slice(0, 140).replace(/\|/g, '/') : ''} |`,
    );
    return res;
  }

  const detail = async () =>
    body<{
      summary: { unpacked: number; packed: number; wasted: number };
      skus: { productId: string; currentStock: number; batchId: string }[];
      runs: { id: string; packedBy: { id: string } }[];
    }>(await api().get(`/bulk-batches/${bulkId}`).set(as(owner)));

  const stockOf = async (productId: string) =>
    (await detail()).skus.find((s) => s.productId === productId)
      ?.currentStock ?? 0;

  const pack = (
    id: string,
    token: string,
    lines: { productId: string; units: number }[],
    expected: number,
    extra: Record<string, unknown> = {},
  ) =>
    call(
      id,
      `POST /bulk-batches/:id/pack ${lines.map((l) => `${l.units}x${Object.keys(p).find((k) => p[k] === l.productId)}`).join(' + ')}`,
      expected,
      api()
        .post(`/bulk-batches/${bulkId}/pack`)
        .set(as(token))
        .send({ lines, ...extra }),
    );

  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 03 Owner',
        email: 'task03-owner@example.com',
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

    owner = await login('task03-owner@example.com');
    const s = await api().post('/users').set(as(owner)).send({
      fullName: 'Task 03 Staff',
      email: 'task03-staff@example.com',
      password,
    });
    expect(s.status).toBe(201);
    staffId = body<{ id: string }>(s).id;
    staff = await login('task03-staff@example.com');
  });

  afterAll(async () => {
    if (process.env.TASK03_API_LOG) {
      writeFileSync(
        process.env.TASK03_API_LOG,
        `# TASK-03 API log (e2e suite, synthetic data, disposable DB)\n\nNo global prefix. Tokens/passwords never recorded.\n\n| ID | METHOD path | expected | actual status | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  const product = (
    sku: string,
    variantOrSize: string,
    extra: Record<string, unknown>,
  ) => ({
    sku,
    productName: 'Test Oil',
    variantOrSize,
    sellingPrice: 100,
    category: 'Test',
    ...extra,
  });

  it('E1 products: Owner 201, Staff 403, normalized duplicate 409', async () => {
    for (const [key, sku, variant, weight] of [
      ['oil25', 'TEST-OIL-25G', '25g', 25],
      ['oil50', 'TEST-OIL-50G', '50g', 50],
      ['oil100', 'TEST-OIL-100G', '100g', 100],
    ] as const) {
      const r = await call(
        'E1',
        `POST /products ${sku} (owner)`,
        201,
        api()
          .post('/products')
          .set(as(owner))
          .send(
            product(sku, variant, {
              packWeightValue: weight,
              packWeightUnit: 'G',
            }),
          ),
      );
      expect(r.status).toBe(201);
      p[key] = body<{ id: string }>(r).id;
    }
    const mist = await call(
      'E1',
      'POST /products TEST-MIST-100ML (owner)',
      201,
      api()
        .post('/products')
        .set(as(owner))
        .send({
          ...product('TEST-MIST-100ML', '100ml', {
            packWeightValue: 100,
            packWeightUnit: 'ML',
          }),
          productName: 'Test Mist',
        }),
    );
    p.mist = body<{ id: string }>(mist).id;
    const noWeight = await api()
      .post('/products')
      .set(as(owner))
      .send(product('TEST-OIL-SAMPLE', 'sample', {}));
    p.noweight = body<{ id: string }>(noWeight).id;
    const inactive = await api()
      .post('/products')
      .set(as(owner))
      .send(
        product('TEST-OIL-10G', '10g', {
          packWeightValue: 10,
          packWeightUnit: 'G',
          isActive: false,
        }),
      );
    p.inactive = body<{ id: string }>(inactive).id;

    const staffCreate = await call(
      'E1',
      'POST /products (staff)',
      403,
      api()
        .post('/products')
        .set(as(staff))
        .send(product('TEST-STAFF-1', '1g', {})),
    );
    expect(staffCreate.status).toBe(403);

    const dup = await call(
      'E1',
      'POST /products "test oil" / "25 G" (new sku)',
      409,
      api()
        .post('/products')
        .set(as(owner))
        .send({
          ...product('TEST-OIL-DUP', '25 G', {}),
          productName: 'test oil',
        }),
    );
    expect(dup.status).toBe(409);
  });

  it('E2 website rule: inactive or PROVISIONAL → 400; deactivating forces website off', async () => {
    const inactiveWeb = await call(
      'E2',
      'POST /products inactive + website=true',
      400,
      api()
        .post('/products')
        .set(as(owner))
        .send({
          ...product('TEST-WEB-INACTIVE', 'w1', {}),
          approvalStatus: 'APPROVED',
          isActive: false,
          isWebsiteAvailable: true,
        }),
    );
    expect(inactiveWeb.status).toBe(400);

    const provisionalWeb = await call(
      'E2',
      'PATCH /products/:id PROVISIONAL + website=true',
      400,
      api()
        .patch(`/products/${p.oil25}`)
        .set(as(owner))
        .send({ isWebsiteAvailable: true }),
    );
    expect(provisionalWeb.status).toBe(400);

    const web = await call(
      'E2',
      'POST /products APPROVED + active + website=true',
      201,
      api()
        .post('/products')
        .set(as(owner))
        .send({
          ...product('TEST-WEB-1', 'w2', {}),
          approvalStatus: 'APPROVED',
          isWebsiteAvailable: true,
        }),
    );
    expect(web.status).toBe(201);
    const off = await call(
      'E2',
      'PATCH /products/:id isActive=false',
      200,
      api()
        .patch(`/products/${body<{ id: string }>(web).id}`)
        .set(as(owner))
        .send({ isActive: false }),
    );
    expect(off.status).toBe(200);
    expect(body<{ isWebsiteAvailable: boolean }>(off).isWebsiteAvailable).toBe(
      false,
    );
  });

  it('E3 prisma db seed twice → 104 BN- products both times', async () => {
    const apiRoot = path.resolve(__dirname, '../../..');
    const seed = () =>
      spawnSync(
        process.platform === 'win32'
          ? (process.env.ComSpec ?? 'cmd.exe')
          : 'pnpm',
        process.platform === 'win32'
          ? ['/d', '/s', '/c', '"pnpm exec prisma db seed"']
          : ['exec', 'prisma', 'db', 'seed'],
        {
          cwd: apiRoot,
          env: process.env,
          encoding: 'utf8',
          windowsVerbatimArguments: true,
        },
      );
    const count = () =>
      prisma.product.count({ where: { sku: { startsWith: 'BN-' } } });

    const first = seed();
    if (first.status !== 0) console.error(first.stdout, first.stderr);
    const c1 = await count();
    const second = seed();
    const c2 = await count();
    log.push(
      `| E3 | CLI prisma db seed ×2 | exit 0/0, 104/104 | ${first.status}/${second.status} | BN- products after run 1: ${c1}, after run 2: ${c2} |`,
    );
    expect([first.status, second.status]).toEqual([0, 0]);
    expect([c1, c2]).toEqual([104, 104]);
  });

  it('E4 bulk create; duplicate code (case-insensitive) → 409', async () => {
    const r = await call(
      'E4',
      'POST /bulk-batches TO-T1 10000 G (staff)',
      201,
      api().post('/bulk-batches').set(as(staff)).send({
        code: ' to-t1 ',
        formulationName: 'Test Oil',
        unit: 'G',
        manufacturedQuantity: 10000,
        manufacturedAt: '2026-11-01',
        expiryDate: '2027-11-01',
      }),
    );
    expect(r.status).toBe(201);
    expect(body<{ code: string }>(r).code).toBe('TO-T1');
    bulkId = body<{ id: string }>(r).id;

    const dup = await call(
      'E4',
      'POST /bulk-batches "to-t1" duplicate',
      409,
      api().post('/bulk-batches').set(as(owner)).send({
        code: 'to-t1',
        formulationName: 'Other',
        unit: 'G',
        manufacturedQuantity: 1,
        manufacturedAt: '2026-11-01',
        expiryDate: '2027-11-01',
      }),
    );
    expect(dup.status).toBe(409);
    expect(message(dup)).toContain('Test Oil');
  });

  it('E5 run 1 by Staff: 40x25 + 40x50 + 20x100 = 5000', async () => {
    const r = await pack(
      'E5',
      staff,
      [
        { productId: p.oil25, units: 40 },
        { productId: p.oil50, units: 40 },
        { productId: p.oil100, units: 20 },
      ],
      201,
    );
    expect(r.status).toBe(201);
    const runId = body<{ runId: string }>(r).runId;
    const d = await detail();
    expect(d.summary.unpacked).toBe(5000);
    child = Object.fromEntries(d.skus.map((s) => [s.productId, s.batchId]));
    expect(await stockOf(p.oil25)).toBe(40);
    expect(await stockOf(p.oil50)).toBe(40);
    expect(await stockOf(p.oil100)).toBe(20);
    const moves = await prisma.stockMovement.count({
      where: { movementType: 'IN', note: { contains: `run ${runId}` } },
    });
    expect(moves).toBe(3);
    const run = await prisma.packingRun.findUniqueOrThrow({
      where: { id: runId },
    });
    expect(run.packedById).toBe(staffId);
    log.push(
      `| E5 | GET /bulk-batches/:id | unpacked 5000, stock 40/40/20, 3 IN, packedBy staff | 200 | unpacked=${d.summary.unpacked}; IN movements=${moves}; packedBy staff=${run.packedById === staffId} |`,
    );
  });

  it('E6 run 2 later: 20x100 tops up the SAME child batch', async () => {
    const batchesBefore = await prisma.batch.count({
      where: { bulkBatchId: bulkId },
    });
    const later = new Date(Date.now() + 3600_000).toISOString();
    const r = await pack(
      'E6',
      owner,
      [{ productId: p.oil100, units: 20 }],
      201,
      {
        packedAt: later,
      },
    );
    expect(r.status).toBe(201);
    const d = await detail();
    expect(d.summary.unpacked).toBe(3000);
    expect(d.skus.find((s) => s.productId === p.oil100)?.batchId).toBe(
      child[p.oil100],
    );
    expect(await stockOf(p.oil100)).toBe(40);
    const batchesAfter = await prisma.batch.count({
      where: { bulkBatchId: bulkId },
    });
    expect(batchesAfter).toBe(batchesBefore);
    log.push(
      `| E6 | GET /bulk-batches/:id | unpacked 3000, same 100g batch, stock 40, no new batch | 200 | unpacked=${d.summary.unpacked}; child batches ${batchesBefore}→${batchesAfter} |`,
    );
  });

  it('E7 over-pack is refused and changes nothing (all-or-nothing)', async () => {
    const r1 = await pack(
      'E7',
      owner,
      [{ productId: p.oil100, units: 31 }],
      400,
    );
    expect(r1.status).toBe(400);
    expect(message(r1)).toContain('Only 3000 g unpacked');
    const r2 = await pack(
      'E7',
      owner,
      [
        { productId: p.oil25, units: 10 },
        { productId: p.oil100, units: 30 },
      ],
      400,
    );
    expect(r2.status).toBe(400);
    const d = await detail();
    expect(d.summary.unpacked).toBe(3000);
    expect(await stockOf(p.oil25)).toBe(40);
  });

  it('E8 concurrency: two parallel 2000 g packs with 3000 unpacked → one 201, one 400', async () => {
    const [a, b] = await Promise.all([
      api()
        .post(`/bulk-batches/${bulkId}/pack`)
        .set(as(owner))
        .send({ lines: [{ productId: p.oil100, units: 20 }] }),
      api()
        .post(`/bulk-batches/${bulkId}/pack`)
        .set(as(staff))
        .send({ lines: [{ productId: p.oil100, units: 20 }] }),
    ]);
    log.push(
      `| E8 | POST /bulk-batches/:id/pack 20x100 ×2 in parallel | one 201 + one 400 | ${a.status}, ${b.status} | ${[
        a,
        b,
      ]
        .filter((x) => x.status === 400)
        .map(message)
        .join('')} |`,
    );
    expect([a.status, b.status].sort()).toEqual([201, 400]);
    expect((await detail()).summary.unpacked).toBe(1000);
  });

  it('E9 validation: ML into G, no pack weight, inactive, fractional units → 400', async () => {
    for (const [label, lines] of [
      ['ML product into G bulk', [{ productId: p.mist, units: 1 }]],
      ['product without pack weight', [{ productId: p.noweight, units: 1 }]],
      ['inactive product', [{ productId: p.inactive, units: 1 }]],
      ['units 2.5', [{ productId: p.oil25, units: 2.5 }]],
    ] as const) {
      const r = await call(
        'E9',
        `POST /bulk-batches/:id/pack ${label}`,
        400,
        api()
          .post(`/bulk-batches/${bulkId}/pack`)
          .set(as(owner))
          .send({ lines }),
      );
      expect(r.status).toBe(400);
    }
    expect((await detail()).summary.unpacked).toBe(1000);
  });

  it('E10 wastage: Staff 403; Owner 500 → unpacked 500; 600 → 400', async () => {
    const s = await call(
      'E10',
      'POST /bulk-batches/:id/wastage 500 (staff)',
      403,
      api()
        .post(`/bulk-batches/${bulkId}/wastage`)
        .set(as(staff))
        .send({ quantity: 500, reason: 'spill' }),
    );
    expect(s.status).toBe(403);
    const o = await call(
      'E10',
      'POST /bulk-batches/:id/wastage 500 (owner)',
      201,
      api()
        .post(`/bulk-batches/${bulkId}/wastage`)
        .set(as(owner))
        .send({ quantity: 500, reason: 'spill during transfer' }),
    );
    expect(o.status).toBe(201);
    expect((await detail()).summary.unpacked).toBe(500);
    const over = await call(
      'E10',
      'POST /bulk-batches/:id/wastage 600 (owner)',
      400,
      api()
        .post(`/bulk-batches/${bulkId}/wastage`)
        .set(as(owner))
        .send({ quantity: 600, reason: 'too much' }),
    );
    expect(over.status).toBe(400);
  });

  it('E11 bulk PATCH: unit after runs 409; below packed+wasted 400; expiry cascades; Staff 403', async () => {
    const unit = await call(
      'E11',
      'PATCH /bulk-batches/:id unit=ML after runs',
      409,
      api()
        .patch(`/bulk-batches/${bulkId}`)
        .set(as(owner))
        .send({ unit: 'ML' }),
    );
    expect(unit.status).toBe(409);
    const qty = await call(
      'E11',
      'PATCH /bulk-batches/:id manufacturedQuantity=9000 (< 9500)',
      400,
      api()
        .patch(`/bulk-batches/${bulkId}`)
        .set(as(owner))
        .send({ manufacturedQuantity: 9000 }),
    );
    expect(qty.status).toBe(400);
    const exp = await call(
      'E11',
      'PATCH /bulk-batches/:id expiryDate=2027-06-30',
      200,
      api()
        .patch(`/bulk-batches/${bulkId}`)
        .set(as(owner))
        .send({ expiryDate: '2027-06-30' }),
    );
    expect(exp.status).toBe(200);
    const children = await prisma.batch.findMany({
      where: { bulkBatchId: bulkId },
    });
    expect(children.length).toBe(3);
    children.forEach((c) =>
      expect(c.expiryDate.toISOString().slice(0, 10)).toBe('2027-06-30'),
    );
    const st = await call(
      'E11',
      'PATCH /bulk-batches/:id (staff)',
      403,
      api()
        .patch(`/bulk-batches/${bulkId}`)
        .set(as(staff))
        .send({ notes: 'x' }),
    );
    expect(st.status).toBe(403);
  });

  it('E12 product lock on batches', async () => {
    const c = await call(
      'E12',
      'PATCH /batches/<child 25g> productId → 50g',
      409,
      api()
        .patch(`/batches/${child[p.oil25]}`)
        .set(as(owner))
        .send({ productId: p.oil50 }),
    );
    expect(c.status).toBe(409);

    const mk = (batchNumber: string) =>
      api().post('/batches').set(as(owner)).send({
        productId: p.oil50,
        batchNumber,
        expiryDate: '2028-01-01',
        plannedQuantity: 10,
        batchOwnerId: ownerId,
      });
    const d1 = await mk('T03-DIRECT-1');
    expect(d1.status).toBe(201);
    const d1Id = body<{ id: string }>(d1).id;
    const mv = await api()
      .post('/inventory/stock-movements')
      .set(as(owner))
      .send({
        batchId: d1Id,
        productId: p.oil50,
        movementType: 'IN',
        quantity: 5,
        note: 'opening stock (test)',
      });
    expect(mv.status).toBe(201);
    const locked = await call(
      'E12',
      'PATCH /batches/<direct with movement> productId',
      409,
      api()
        .patch(`/batches/${d1Id}`)
        .set(as(owner))
        .send({ productId: p.oil100 }),
    );
    expect(locked.status).toBe(409);

    const d2 = await mk('T03-DIRECT-2');
    const free = await call(
      'E12',
      'PATCH /batches/<fresh direct, no movements> productId',
      200,
      api()
        .patch(`/batches/${body<{ id: string }>(d2).id}`)
        .set(as(owner))
        .send({ productId: p.oil100 }),
    );
    expect(free.status).toBe(200);
  });

  it('E13 no double count: stock summary = child batch stock only', async () => {
    const r = await call(
      'E13',
      'GET /batches/stock-summary',
      200,
      api().get('/batches/stock-summary').set(as(owner)),
    );
    const rows =
      body<
        { productId: string; totalStock: number; batches: { id: string }[] }[]
      >(r);
    const oil100 = rows.find((x) => x.productId === p.oil100)!;
    expect(oil100.totalStock).toBe(60);
    const allBatchStock = await prisma.batch.aggregate({
      _sum: { currentQuantity: true },
    });
    const summaryTotal = rows.reduce((s, x) => s + x.totalStock, 0);
    expect(summaryTotal).toBe(Number(allBatchStock._sum.currentQuantity));
    const json = JSON.stringify(rows);
    expect(json).not.toContain(bulkId);
    log.push(
      `| E13 | GET /batches/stock-summary | Test Oil 100g = 60; summary total = Σ batch stock | 200 | 100g totalStock=${oil100.totalStock}; summary total ${summaryTotal} = Σ Batch.currentQuantity ${Number(allBatchStock._sum.currentQuantity)}; bulk id absent |`,
    );
  });

  it('E14 regression: market stock from a child batch decreases its stock', async () => {
    const md = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: '2031-01-05', venue: 'Test Venue' });
    expect(md.status).toBe(201);
    const before = await stockOf(p.oil25);
    const ms = await call(
      'E14',
      'POST /farmer-market/market-stocks child 25g batch qty 5',
      201,
      api()
        .post('/farmer-market/market-stocks')
        .set(as(owner))
        .send({
          marketDayId: body<{ id: string }>(md).id,
          productId: p.oil25,
          batchId: child[p.oil25],
          quantitySent: 5,
        }),
    );
    expect(ms.status).toBe(201);
    const after = await stockOf(p.oil25);
    expect(after).toBe(before - 5);
    log.push(
      `| E14 | child 25g batch stock | ${before} → ${before - 5} | 200 | ${before} → ${after} |`,
    );
  });

  // ---------------------------------------------------------------- TASK-05 additions

  it('A1 wrong formulation: a same-unit product of another formulation → 400', async () => {
    const mistG = await api()
      .post('/products')
      .set(as(owner))
      .send({
        ...product('TEST-MIST-100G', '100g', {
          packWeightValue: 100,
          packWeightUnit: 'G',
        }),
        productName: 'Test Mist',
      });
    expect(mistG.status).toBe(201);
    p.mistG = body<{ id: string }>(mistG).id;
    const before = (await detail()).summary.unpacked;
    const r = await call(
      'A1',
      'POST /bulk-batches/:id/pack Test Mist 100g (G) into Test Oil bulk',
      400,
      api()
        .post(`/bulk-batches/${bulkId}/pack`)
        .set(as(owner))
        .send({ lines: [{ productId: p.mistG, units: 1 }] }),
    );
    expect(r.status).toBe(400);
    expect(message(r)).toContain(
      'Test Mist 100g does not belong to formulation Test Oil',
    );
    expect((await detail()).summary.unpacked).toBe(before);
  });

  it('A3 Krishna path on a lot without bulk: production 100 → pack 40 → pack 30 → stock 70; pack 31 → 400', async () => {
    const lot = await api().post('/batches').set(as(owner)).send({
      productId: p.oil25,
      batchNumber: 'T05-KRISHNA-1',
      expiryDate: '2028-06-30',
      plannedQuantity: 100,
      batchOwnerId: ownerId,
    });
    expect(lot.status).toBe(201);
    const lotId = body<{ id: string }>(lot).id;
    p.krishnaLot = lotId;
    const prod = await call(
      'A3',
      'POST /batches/:id/production 100 (lot without bulk)',
      201,
      api()
        .post(`/batches/${lotId}/production`)
        .set(as(staff))
        .send({ manufacturedQuantity: 100 }),
    );
    expect(prod.status).toBe(201);
    const prodId = body<{ id: string }>(prod).id;
    const packUrl = `/batches/${lotId}/production/${prodId}/pack`;
    for (const [qty, expected] of [
      [40, 201],
      [30, 201],
      [31, 400],
    ] as const) {
      const r = await call(
        'A3',
        `POST /batches/:id/production/:pid/pack ${qty}`,
        expected,
        api().post(packUrl).set(as(staff)).send({ packedQuantity: qty }),
      );
      expect(r.status).toBe(expected);
    }
    const b = await prisma.batch.findUniqueOrThrow({ where: { id: lotId } });
    expect(Number(b.currentQuantity)).toBe(70);
    log.push(
      `| A3 | lot stock after 40 + 30 packed | 70 | 200 | ${Number(b.currentQuantity)} |`,
    );
  });

  it('A3 production on a lot packed from bulk → 409; Staff stock IN → 403', async () => {
    const r = await call(
      'A3',
      'POST /batches/<child lot of TO-T1>/production',
      409,
      api()
        .post(`/batches/${child[p.oil25]}/production`)
        .set(as(owner))
        .send({ manufacturedQuantity: 100 }),
    );
    expect(r.status).toBe(409);
    expect(message(r)).toContain(
      'Stock for this lot comes from bulk batch TO-T1; pack it there',
    );

    const inStaff = await call(
      'A3',
      'POST /inventory/stock-movements IN (staff)',
      403,
      api().post('/inventory/stock-movements').set(as(staff)).send({
        batchId: p.krishnaLot,
        productId: p.oil25,
        movementType: 'IN',
        quantity: 1,
        note: 'x',
      }),
    );
    expect(inStaff.status).toBe(403);
  });

  it('A4 child lot through market, inventory, orders and exports', async () => {
    const lot = child[p.oil100];
    const stock = async () =>
      Number(
        (await prisma.batch.findUniqueOrThrow({ where: { id: lot } }))
          .currentQuantity,
      );
    const start = await stock();

    const md = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: '2031-02-01', venue: 'Test Venue' });
    const marketDayId = body<{ id: string }>(md).id;
    const ms = await call(
      'A4',
      'POST /farmer-market/market-stocks child 100g lot qty 10',
      201,
      api().post('/farmer-market/market-stocks').set(as(staff)).send({
        marketDayId,
        productId: p.oil100,
        batchId: lot,
        quantitySent: 10,
      }),
    );
    expect(ms.status).toBe(201);
    // Market returns are recorded once the market day is locked (farmer-market rule).
    const lock = await api()
      .patch(`/farmer-market/market-days/${marketDayId}/status`)
      .set(as(owner))
      .send({ status: 'LOCKED' });
    expect(lock.status).toBe(200);
    const ret = await call(
      'A4',
      'POST /farmer-market/market-movements RETURNED 4',
      201,
      api().post('/farmer-market/market-movements').set(as(staff)).send({
        marketDayId,
        productId: p.oil100,
        batchId: lot,
        movementType: 'RETURNED',
        quantity: 4,
      }),
    );
    expect(ret.status).toBe(201);
    expect(await stock()).toBe(start - 10 + 4);

    const cust = await api()
      .post('/customers')
      .set(as(staff))
      .send({ customerName: 'Test A4 Gift Customer' });
    const customerId = body<{ id: string }>(cust).id;
    const gift = await call(
      'A4',
      'POST /inventory/stock-movements GIFT 2 + customer',
      201,
      api().post('/inventory/stock-movements').set(as(staff)).send({
        batchId: lot,
        productId: p.oil100,
        movementType: 'GIFT',
        quantity: 2,
        customerId,
      }),
    );
    expect(gift.status).toBe(201);
    const dmg = await call(
      'A4',
      'POST /inventory/stock-movements DAMAGE 1',
      201,
      api().post('/inventory/stock-movements').set(as(staff)).send({
        batchId: lot,
        productId: p.oil100,
        movementType: 'DAMAGE',
        quantity: 1,
      }),
    );
    expect(dmg.status).toBe(201);
    const afterInventory = await stock();
    expect(afterInventory).toBe(start - 10 + 4 - 2 - 1);

    const order = await call(
      'A4',
      'POST /orders for Test Oil 100g (orders do not move stock yet)',
      201,
      api()
        .post('/orders')
        .set(as(owner))
        .send({
          customerId,
          orderType: 'DIRECT',
          items: [{ productId: p.oil100, quantity: 2 }],
        }),
    );
    expect(order.status).toBe(201);
    expect(await stock()).toBe(afterInventory);

    const summary = await api().get('/batches/stock-summary').set(as(owner));
    const row = body<
      {
        productId: string;
        batches: { batchNumber: string; expiryDate: string }[];
      }[]
    >(summary).find((x) => x.productId === p.oil100)!;
    const inSummary = row.batches.find(
      (b) => b.batchNumber === 'TO-T1/TEST-OIL-100G',
    );
    expect(inSummary?.expiryDate).toBeTruthy();

    const stockCsv = await api()
      .get('/reports/export/stock/csv')
      .set(as(owner));
    const moveCsv = await api()
      .get('/reports/export/inventory-movements/csv')
      .set(as(owner));
    expect(stockCsv.status).toBe(200);
    expect(moveCsv.status).toBe(200);
    const stockLine = stockCsv.text
      .split('\n')
      .find((l) => l.includes('TO-T1/TEST-OIL-100G'))!;
    expect(stockLine).toContain('2027-06-30');
    expect(moveCsv.text).toMatch(/TO-T1\/TEST-OIL-100G[^\n]*2027-06-30/);
    log.push(
      `| A4 | child 100g lot: transfer 10, return 4, gift 2, damage 1, order 2 | ${start} → ${start - 9}; order leaves stock unchanged | 200 | ${start} → ${await stock()}; stock-summary + CSV exports list the lot with batch number and expiry |`,
    );
  });

  it('A3 no double counting: Σ lot stock = Σ signed movements per product', async () => {
    const sign: Record<string, number> = {
      IN: 1,
      RETURN: 1,
      OUT: -1,
      DAMAGE: -1,
      GIFT: -1,
      SAMPLE: -1,
    };
    const results: string[] = [];
    for (const key of ['oil25', 'oil50', 'oil100']) {
      const productId = p[key];
      const lots = await prisma.batch.aggregate({
        where: { productId },
        _sum: { currentQuantity: true },
      });
      const moves = await prisma.stockMovement.findMany({
        where: { productId },
      });
      // Market-day gift/sample/damage left the lot with the transfer OUT (F5).
      const net = moves
        .filter(countsAgainstLot)
        .reduce(
          (s, m) => s + (sign[m.movementType] ?? 0) * Number(m.quantity),
          0,
        );
      const lotSum = Number(lots._sum.currentQuantity ?? 0);
      results.push(`${key}: lots ${lotSum} = movements ${net}`);
      expect(lotSum).toBe(net);
    }
    log.push(
      `| A3 | Σ Batch.currentQuantity vs Σ(IN+RETURN−OUT−DAMAGE−GIFT−SAMPLE) | equal per product | 200 | ${results.join('; ')} |`,
    );
  });
});
