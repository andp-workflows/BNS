import { promises as fs } from 'fs';

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import PDFDocument from 'pdfkit';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from '../app.module';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';

/**
 * TASK-13 WP-D: settings (BRD 10.15) and the opening-stock import (BRD 10.3,
 * §13). Gated by TASK13D_E2E=1 on a disposable DATABASE_URL. Synthetic data only.
 */
const describeDatabase =
  process.env.TASK13D_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const BUSINESS = [
  'BUSINESS_ADDRESS',
  'BUSINESS_PHONE',
  'BUSINESS_EMAIL',
  'BUSINESS_GSTIN',
];
const isoDay = (offset: number) =>
  new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);

describeDatabase('TASK-13 WP-D Settings and opening stock (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  const id: Record<string, string> = {};
  const P: Record<string, string> = {};

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  const note = (tag: string, label: string, expected: string, actual: string) =>
    log.push(`| ${tag} | ${label} | ${expected} | — | ${actual} |`);
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  /** What pdfkit is asked to print for the invoice (same capture as TASK-09 E3). */
  async function pdfLines() {
    const lines: string[] = [];
    type TextFn = (this: unknown, ...a: unknown[]) => unknown;
    const proto = (PDFDocument as unknown as { prototype: { text: TextFn } })
      .prototype;
    const real = proto.text;
    const wrap = jest.spyOn(proto, 'text').mockImplementation(function (
      this: unknown,
      ...args: unknown[]
    ) {
      lines.push(String(args[0]));
      return real.apply(this, args);
    });
    const r = await api()
      .get(`/invoices/${id.invoice}/pdf`)
      .set(as(owner))
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    wrap.mockRestore();
    expect(r.status).toBe(200);
    return lines;
  }
  const settings = (dto: object, t = owner) =>
    api().patch('/settings').set(as(t)).send(dto);
  const importCsv = (csv: string, confirm: boolean, t = owner) =>
    api()
      .post('/inventory/opening-stock/import')
      .set(as(t))
      .send({ fileName: 'test-opening.csv', csv, confirm });

  beforeAll(async () => {
    for (const k of BUSINESS) delete process.env[k];
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 13D Owner',
        email: 'task13d-owner@example.com',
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
    owner = await login('task13d-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 13D Staff',
      email: 'task13d-staff@example.com',
      password,
    });
    staff = await login('task13d-staff@example.com');
    for (const k of ['A', 'C', 'X']) {
      const p = await api()
        .post('/products')
        .set(as(owner))
        .send({
          sku: `TEST-T13D-${k}`,
          productName: `Test ${k}`,
          variantOrSize: '25g',
          sellingPrice: 100,
          packWeightValue: 25,
          packWeightUnit: 'G',
        });
      P[k] = body<{ id: string }>(p).id;
    }
    // Test data: X is inactive.
    await prisma.product.update({
      where: { id: P.X },
      data: { isActive: false },
    });
    for (const [num, k] of [
      ['T13D-EXIST', 'A'],
      ['T13D-OTHER', 'C'],
    ] as const) {
      const b = await api().post('/batches').set(as(owner)).send({
        productId: P[k],
        batchNumber: num,
        expiryDate: '2032-12-31',
        plannedQuantity: 10,
        batchOwnerId: id.owner,
      });
      id[num] = body<{ id: string }>(b).id;
    }
    await api().post('/inventory/stock-movements').set(as(owner)).send({
      batchId: id['T13D-EXIST'],
      productId: P.A,
      movementType: 'IN',
      quantity: 5,
      note: 'opening stock (test)',
    });
    // An invoice to print.
    const c = await api()
      .post('/customers')
      .set(as(owner))
      .send({ customerName: 'Test Invoice Customer' });
    const ord = await api()
      .post('/orders')
      .set(as(staff))
      .send({
        customerId: body<{ id: string }>(c).id,
        orderType: 'DIRECT',
        items: [{ productId: P.A, quantity: 1 }],
      });
    const orderId = body<{ id: string }>(ord).id;
    await api()
      .post('/payments')
      .set(as(staff))
      .send({ orderId, mode: 'CASH', amount: 100 });
    await api()
      .patch(`/orders/${orderId}/status`)
      .set(as(staff))
      .send({ status: 'CONFIRMED' });
    const inv = await api().post('/invoices').set(as(staff)).send({ orderId });
    expect(inv.status).toBe(201);
    id.invoice = body<{ id: string }>(inv).id;
  });

  afterAll(async () => {
    for (const k of BUSINESS) delete process.env[k];
    if (process.env.TASK13D_API_LOG) {
      await fs.writeFile(
        process.env.TASK13D_API_LOG,
        `# TASK-13 WP-D API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | check | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('D1 settings: Staff PATCH 403, Owner 200 + audit; Staff GET 200', async () => {
    const s = await settings({ businessName: 'Test Business' }, staff);
    const o = await settings({
      businessName: 'Test Business',
      businessAddress: 'Test settings address',
      businessPhone: '+91 90000 00134',
      businessEmail: 'settings@example.com',
      businessGstin: '27ABCDE1234F1Z5',
      lowStockThreshold: 10,
    });
    const g = await api().get('/settings').set(as(staff));
    const audit = await prisma.auditLog.findFirst({
      where: { action: 'settings.update' },
      orderBy: { createdAt: 'desc' },
    });
    expect([s.status, o.status, g.status]).toEqual([403, 200, 200]);
    expect(audit?.actorId).toBe(id.owner);
    expect(audit?.after).toMatchObject({
      businessAddress: 'Test settings address',
    });
    expect(
      body<{ businessPhone: string; paymentModes: string[] }>(g),
    ).toMatchObject({
      businessPhone: '+91 90000 00134',
      paymentModes: ['UPI', 'BANK_TRANSFER', 'HDFC', 'CASH', 'PENDING'],
    });
    const bad = await settings({ businessGstin: 'not-a-gstin' });
    expect(bad.status).toBe(400);
    note(
      'D1',
      'Staff PATCH / Owner PATCH / Staff GET; audit; bad GSTIN',
      '403 / 200 / 200; settings.update by Owner; 400',
      `${s.status} / ${o.status} / ${g.status}; ${audit?.action} by ${audit?.actorId === id.owner ? 'Owner' : '?'}; ${bad.status}`,
    );
  });

  it('D2 invoice PDF: settings values; settings empty + env → env; both empty → lines omitted', async () => {
    const withSettings = await pdfLines();
    expect(withSettings).toEqual(
      expect.arrayContaining([
        'Test Business',
        'Test settings address',
        'Phone: +91 90000 00134',
        'Email: settings@example.com',
        'GSTIN: 27ABCDE1234F1Z5',
      ]),
    );
    expect(
      (
        await settings({
          businessName: '',
          businessAddress: '',
          businessPhone: '',
          businessEmail: '',
          businessGstin: '',
        })
      ).status,
    ).toBe(200);
    Object.assign(process.env, {
      BUSINESS_ADDRESS: 'Test env address',
      BUSINESS_PHONE: 'TEST-ENV-PHONE',
      BUSINESS_EMAIL: 'env@example.com',
      BUSINESS_GSTIN: 'TEST-ENV-GSTIN',
    });
    const withEnv = await pdfLines();
    expect(withEnv).toEqual(
      expect.arrayContaining([
        'Bhini Naturals',
        'Test env address',
        'Phone: TEST-ENV-PHONE',
        'Email: env@example.com',
        'GSTIN: TEST-ENV-GSTIN',
      ]),
    );
    for (const k of BUSINESS) delete process.env[k];
    const none = await pdfLines();
    expect(none.some((l) => /^(Phone|Email|GSTIN): |address/.test(l))).toBe(
      false,
    );
    note(
      'D2',
      'PDF business lines: settings / env fallback / none',
      'settings values / env values / omitted',
      `${withSettings.filter((l) => /^(Phone|GSTIN)/.test(l)).join(', ')} / ${withEnv.filter((l) => /^(Phone|GSTIN)/.test(l)).join(', ')} / none`,
    );
  });

  const header = 'sku,batch_number,expiry_date,quantity,note';
  const good = [
    `TEST-T13D-A,T13D-NEW-1,${isoDay(300)},12,shelf A`,
    `TEST-T13D-A,T13D-NEW-2,${isoDay(400)},8,`,
    `TEST-T13D-C,T13D-NEW-3,${isoDay(500)},20,"shelf B, top"`,
    `TEST-T13D-C,T13D-NEW-4,${isoDay(200)},3.5,loose`,
    `TEST-T13D-A,T13D-NEW-5,${isoDay(-10)},2,past expiry`, // WARNING, still importable
  ];
  const bad = [
    `TEST-T13D-NOPE,T13D-BAD-1,${isoDay(300)},5,`, // unknown SKU
    `TEST-T13D-X,T13D-BAD-2,${isoDay(300)},5,`, // inactive product
    `TEST-T13D-A,T13D-BAD-3,31-12-2027,5,`, // bad date
    `TEST-T13D-A,T13D-BAD-4,${isoDay(300)},0,`, // quantity 0
    `TEST-T13D-A,T13D-OTHER,${isoDay(300)},5,`, // batch of another product
    `TEST-T13D-A,T13D-EXIST,${isoDay(300)},5,`, // batch already exists
    `TEST-T13D-A,T13D-NEW-1,${isoDay(300)},5,`, // repeated in this file
  ];
  const csv = [header, ...good, ...bad].join('\r\n');

  it('D3 dry run flags exactly the bad rows; nothing written', async () => {
    const before = [
      await prisma.batch.count(),
      await prisma.stockMovement.count(),
    ];
    const r = await importCsv(csv, false);
    expect(r.status).toBe(201);
    const res = body<{
      dryRun: boolean;
      rows: {
        line: number;
        batchNumber: string;
        status: string;
        messages: string[];
      }[];
      summary: {
        total: number;
        ok: number;
        warnings: number;
        errors: number;
        imported: number;
      };
    }>(r);
    expect(res.dryRun).toBe(true);
    expect(res.summary).toEqual({
      total: 12,
      ok: 4,
      warnings: 1,
      errors: 7,
      imported: 0,
    });
    const msg = (line: number) =>
      res.rows.find((x) => x.line === line)!.messages.join('; ');
    expect(msg(7)).toContain('Unknown SKU');
    expect(msg(8)).toContain('inactive');
    expect(msg(9)).toContain('YYYY-MM-DD');
    expect(msg(10)).toContain('Quantity');
    expect(msg(11)).toContain('another product');
    expect(msg(12)).toContain('already exists');
    expect(msg(13)).toContain('repeated');
    expect(res.rows.find((x) => x.line === 6)?.status).toBe('WARNING');
    expect([
      await prisma.batch.count(),
      await prisma.stockMovement.count(),
    ]).toEqual(before);
    note(
      'D3',
      'dry run of 12 rows',
      '4 OK + 1 WARNING (past expiry) + 7 ERROR (unknown SKU, inactive, bad date, qty 0, other product, already exists, repeated); nothing written',
      `${res.summary.ok} OK + ${res.summary.warnings} WARNING + ${res.summary.errors} ERROR; batches/movements unchanged`,
    );
  });

  it('D4 confirm imports the 5 rows once; re-run imports nothing; Staff 403', async () => {
    const before = await prisma.batch.count();
    const r = await importCsv(csv, true);
    const res = body<{ summary: { imported: number } }>(r);
    expect(res.summary.imported).toBe(5);
    expect(await prisma.batch.count()).toBe(before + 5);
    const created = await prisma.batch.findMany({
      where: { batchNumber: { startsWith: 'T13D-NEW-' } },
      include: { stockMovements: true },
      orderBy: { batchNumber: 'asc' },
    });
    expect(
      created.map((b) => [
        b.batchNumber,
        Number(b.currentQuantity),
        b.batchOwnerId,
      ]),
    ).toEqual([
      ['T13D-NEW-1', 12, id.owner],
      ['T13D-NEW-2', 8, id.owner],
      ['T13D-NEW-3', 20, id.owner],
      ['T13D-NEW-4', 3.5, id.owner],
      ['T13D-NEW-5', 2, id.owner],
    ]);
    for (const b of created) {
      expect(b.stockMovements).toHaveLength(1);
      expect(b.stockMovements[0].movementType).toBe('IN');
      expect(b.stockMovements[0].note).toMatch(
        /^Opening stock import test-opening\.csv \d{4}-\d{2}-\d{2}/,
      );
    }
    const audit = await prisma.auditLog.findFirst({
      where: { action: 'stock.opening_import' },
    });
    expect(audit?.after).toMatchObject({
      fileName: 'test-opening.csv',
      imported: 5,
    });

    const again = body<{
      summary: { imported: number; errors: number };
      rows: { batchNumber: string; messages: string[] }[];
    }>(await importCsv(csv, true));
    expect(again.summary.imported).toBe(0);
    expect(
      again.rows
        .filter((x) => x.batchNumber.startsWith('T13D-NEW-'))
        .slice(0, 5)
        .every((x) => x.messages.join().includes('already exists')),
    ).toBe(true);
    expect(await prisma.batch.count()).toBe(before + 5);
    const st = [
      (await importCsv(csv, false, staff)).status,
      (await api().get('/inventory/opening-stock/template').set(as(staff)))
        .status,
      (await api().get('/inventory/opening-stock/template').set(as(owner)))
        .status,
    ];
    expect(st).toEqual([403, 403, 200]);
    note(
      'D4',
      'confirm / re-run / Staff import + template / Owner template',
      '5 imported (owner, IN, note), audit / 0 imported, "already exists" / 403 403 / 200',
      `${res.summary.imported} imported, audit ${audit?.action} / ${again.summary.imported} imported / ${st.join(' ')}`,
    );
  });

  it('D7 the low-stock setting changes the stock-attention low list', async () => {
    const low = async () =>
      body<{ lowThreshold: number; low: { batchNumber: string }[] }>(
        await api().get('/reports/stock-attention').set(as(owner)),
      );
    const at10 = await low();
    expect(await settings({ lowStockThreshold: 4 }).then((r) => r.status)).toBe(
      200,
    );
    const at4 = await low();
    const nums = (x: { low: { batchNumber: string }[] }) =>
      x.low.map((b) => b.batchNumber).sort();
    expect(at10.lowThreshold).toBe(10);
    expect(nums(at10)).toEqual(['T13D-EXIST', 'T13D-NEW-2', 'T13D-NEW-4']);
    expect(at4.lowThreshold).toBe(4);
    expect(nums(at4)).toEqual(['T13D-NEW-4']);
    note(
      'D7',
      'stock-attention low list at threshold 10 → 4',
      'EXIST 4, NEW-2 8, NEW-4 3.5 → NEW-4 only',
      `${nums(at10).join(', ')} → ${nums(at4).join(', ')}`,
    );
  });
});
