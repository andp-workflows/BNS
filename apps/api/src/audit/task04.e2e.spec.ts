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
import { runReceiptBookImport } from '../customers/history-import/receipt-book';
import { AuditService } from './audit.service';

/**
 * TASK-04 e2e: activity log + receipt-book import. Gated by TASK04_E2E=1 on a disposable
 * DATABASE_URL. Synthetic data only.
 */
const describeDatabase =
  process.env.TASK04_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;

interface Log {
  action: string;
  entityId: string;
  actorId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

describeDatabase('TASK-04 activity log + receipt-book import (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let ownerId: string;
  let staffId: string;
  let productId: string;

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  const logsFor = async (entityId: string) =>
    body<{ items: Log[] }>(
      await api().get('/audit-logs').query({ entityId }).set(as(owner)),
    ).items;

  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 04 Owner',
        email: 'task04-owner@example.com',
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
    owner = await login('task04-owner@example.com');
    const s = await api().post('/users').set(as(owner)).send({
      fullName: 'Task 04 Staff',
      email: 'task04-staff@example.com',
      password,
    });
    staffId = body<{ id: string }>(s).id;
    staff = await login('task04-staff@example.com');
  });

  afterAll(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('A1 price change is logged with old -> new', async () => {
    const p = await api().post('/products').set(as(owner)).send({
      sku: 'TEST-AUDIT-OIL-50G',
      productName: 'Test Audit Oil',
      variantOrSize: '50g',
      sellingPrice: 100,
      packWeightValue: 50,
      packWeightUnit: 'G',
    });
    expect(p.status).toBe(201);
    productId = body<{ id: string }>(p).id;
    const u = await api()
      .patch(`/products/${productId}`)
      .set(as(owner))
      .send({ sellingPrice: 120.5 });
    expect(u.status).toBe(200);

    const logs = await logsFor(productId);
    const upd = logs.find((l) => l.action === 'product.update')!;
    expect(upd.before).toEqual({ sellingPrice: 100 });
    expect(upd.after).toEqual({ sellingPrice: 120.5 });
    expect(upd.actorId).toBe(ownerId);
    expect(logs.some((l) => l.action === 'product.create')).toBe(true);
  });

  it('A2 user role change is logged with no secrets; password reset logs no password', async () => {
    const s = await api().post('/users').set(as(owner)).send({
      fullName: 'Task 04 Second',
      email: 'task04-second@example.com',
      password,
    });
    const id = body<{ id: string }>(s).id;
    await api().patch(`/users/${id}`).set(as(owner)).send({ role: 'ADMIN' });
    await api()
      .post(`/users/${id}/reset-password`)
      .set(as(owner))
      .send({ newPassword: `${password}x` });
    const logs = await logsFor(id);
    const role = logs.find((l) => l.action === 'user.update')!;
    expect(role.before).toEqual({ role: 'EMPLOYEE' });
    expect(role.after).toEqual({ role: 'ADMIN' });
    expect(logs.some((l) => l.action === 'user.reset-password')).toBe(true);
    const raw = JSON.stringify(await prisma.auditLog.findMany());
    expect(raw).not.toMatch(/"password"|\$2[aby]\$|tokenHash/);
    expect(raw).not.toContain(password);
  });

  it('A3 customer merge is logged on both customers', async () => {
    const t = await api()
      .post('/customers')
      .set(as(staff))
      .send({ customerName: 'Test Audit Target' });
    const src = await api()
      .post('/customers')
      .set(as(staff))
      .send({ customerName: 'Test Audit Source' });
    const tid = body<{ id: string }>(t).id;
    const sid = body<{ id: string }>(src).id;
    const m = await api()
      .post(`/customers/${tid}/merge`)
      .set(as(owner))
      .send({ sourceId: sid });
    expect(m.status).toBe(200);
    const tl = await logsFor(tid);
    expect(tl.find((l) => l.action === 'customer.merge')?.after).toMatchObject({
      mergedFromId: sid,
    });
    expect(tl.find((l) => l.action === 'customer.create')?.actorId).toBe(
      staffId,
    );
    expect(
      (await logsFor(sid)).some((l) => l.action === 'customer.merged-into'),
    ).toBe(true);
  });

  it('A4 pack and wastage are logged; a refused over-pack writes no log', async () => {
    const b = await api().post('/bulk-batches').set(as(staff)).send({
      code: 'TA-1',
      formulationName: 'Test Audit Oil',
      unit: 'G',
      manufacturedQuantity: 1000,
      manufacturedAt: '2026-11-01',
      expiryDate: '2027-11-01',
    });
    const bid = body<{ id: string }>(b).id;
    const pk = await api()
      .post(`/bulk-batches/${bid}/pack`)
      .set(as(staff))
      .send({
        lines: [{ productId, units: 10 }],
      });
    expect(pk.status).toBe(201);
    const before = await prisma.auditLog.count();
    const over = await api()
      .post(`/bulk-batches/${bid}/pack`)
      .set(as(staff))
      .send({
        lines: [{ productId, units: 11 }],
      });
    expect(over.status).toBe(400);
    expect(await prisma.auditLog.count()).toBe(before);
    const logs = await logsFor(bid);
    const pack = logs.find((l) => l.action === 'bulk.pack')!;
    expect(pack.actorId).toBe(staffId);
    expect(pack.after).toMatchObject({
      total: 500,
      lines: [{ sku: 'TEST-AUDIT-OIL-50G', units: 10 }],
    });
    expect(logs.some((l) => l.action === 'bulk.create')).toBe(true);
  });

  it('A5 Staff GET /audit-logs → 403', async () => {
    const r = await api().get('/audit-logs').set(as(staff));
    expect(r.status).toBe(403);
  });

  it('A6 a rolled-back change writes no log', async () => {
    const before = await prisma.auditLog.count();
    await expect(
      prisma.$transaction(async (tx) => {
        await tx.product.update({
          where: { id: productId },
          data: { sellingPrice: 999 },
        });
        await AuditService.record(
          tx,
          ownerId,
          'product.update',
          'Product',
          productId,
          { sellingPrice: 120.5 },
          { sellingPrice: 999 },
        );
        throw new Error('simulated failure after the audit write');
      }),
    ).rejects.toThrow('simulated failure');
    expect(await prisma.auditLog.count()).toBe(before);
    const p = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
    });
    expect(Number(p.sellingPrice)).toBe(120.5);
  });

  it('R1 receipt-book import: preview 0 rows → commit → re-commit 0; HDFC duplicate counted once; live tables unchanged', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bhini-t04-'));
    const reportDir = path.join(dir, 'reports');
    await buildSyntheticReceiptBooks(dir);
    await prisma.customer.create({
      data: { customerName: 'Test Receipt Linked' },
    });

    const live = async () => ({
      orders: await prisma.order.count(),
      sales: await prisma.sale.count(),
      movements: await prisma.stockMovement.count(),
      payments: await prisma.payment.count(),
    });
    const liveBefore = await live();
    const histBefore = await prisma.historicalOrder.count();
    const customersBefore = await prisma.customer.count();

    const preview = await runReceiptBookImport({
      prisma,
      dir,
      mode: 'preview',
      reportDir,
    });
    // 2020 ledger tab: 2 receipts at I-L (ledger rows ignored); 2025 tab: 6; HDFC: 3 (2 dupes of 2025)
    expect(preview.receiptsDetected).toBe(11);
    expect(preview.duplicatesAcrossTabs).toBe(2);
    expect(preview.receiptsKept).toBe(9);
    expect(preview.giftNotes).toBe(1);
    expect(preview.highlighted).toBe(1);
    expect(preview.flags).toMatchObject({
      'no-name': 1,
      'large-amount': 1,
      'suspicious-date': 1,
      'highlighted-in-sheet': 1,
      'linked-by-name': expect.any(Number) as number,
      'also-in-other-tab': 2,
    });
    expect(preview.inserted).toBe(0);
    expect(await prisma.historicalOrder.count()).toBe(histBefore);
    expect(await prisma.customer.count()).toBe(customersBefore);

    const commit = await runReceiptBookImport({
      prisma,
      dir,
      mode: 'commit',
      reportDir,
    });
    expect(commit.inserted).toBe(9);
    const rows = await prisma.historicalOrder.findMany({
      where: { sourceType: 'RECEIPT_BOOK' },
    });
    expect(rows).toHaveLength(9);
    const dup = rows.find((r) => r.receiptNo === '5001')!;
    expect(dup.flags).toContain('also-in:HDFC');
    const hl = rows.find((r) => r.flags.includes('highlighted-in-sheet'))!;
    expect(hl.paymentStatus).toBe('UNKNOWN');
    expect(rows.filter((r) => r.paymentStatus === 'PAID')).toHaveLength(8);
    const linked = await prisma.customer.findFirstOrThrow({
      where: { customerName: 'Test Receipt Linked' },
    });
    expect(rows.find((r) => r.receiptNo === '5000')?.customerId).toBe(
      linked.id,
    );
    expect(rows.find((r) => r.receiptNo === '5000')?.flags).toContain(
      'linked-by-name',
    );
    expect(
      rows.find((r) => r.flags.includes('no-name'))?.customerId,
    ).toBeNull();
    expect(
      await prisma.historicalOrderLine.count({
        where: { historicalOrder: { sourceType: 'RECEIPT_BOOK' } },
      }),
    ).toBe(0);

    const again = await runReceiptBookImport({
      prisma,
      dir,
      mode: 'commit',
      reportDir,
    });
    expect(again.inserted).toBe(0);
    expect(again.files.every((f) => f.status === 'already imported')).toBe(
      true,
    );
    expect(
      await prisma.historicalOrder.count({
        where: { sourceType: 'RECEIPT_BOOK' },
      }),
    ).toBe(9);
    expect(await live()).toEqual(liveBefore);
    await fs.rm(dir, { recursive: true, force: true });
  });
});

/** Synthetic receipt books shaped like the real ones (ledger tab, year tab, HDFC copy). */
export async function buildSyntheticReceiptBooks(dir: string) {
  const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const yellow = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFFF00' },
  } as ExcelJS.Fill;

  const monthly = new ExcelJS.Workbook();
  monthly.addWorksheet('2024').getRow(1).values = ['not a receipt tab'];
  const ledger = monthly.addWorksheet('2020-investment');
  ledger.getRow(1).values = [
    'DATE',
    'OPENING BALANCE',
    'EXPENSE',
    'DEPOSIT',
    'BALANCE',
    'DETAILS',
    null,
    null,
    'DATE',
    'RECEIPT NO.',
    'AMOUNT',
    'DETAILS',
  ];
  // ledger row that looks like a receipt in A-D must be ignored; real receipt at I-L
  ledger.getRow(2).values = [
    d('2020-01-05'),
    25000,
    500,
    'Synthetic ledger text',
    24500,
    'misc',
    null,
    null,
    d('2020-01-05'),
    1921,
    300,
    'Test Receipt Ledger A',
  ];
  ledger.getRow(3).values = [
    d('2020-01-06'),
    24500,
    200,
    '------',
    24300,
    'misc',
    null,
    null,
    d('2020-01-06'),
    1922,
    450,
    'Test Receipt Ledger B',
  ];

  const y25 = monthly.addWorksheet('2025-INVESTMENT');
  y25.getRow(1).values = ['JANUARY 2025'];
  y25.getRow(2).values = [
    d('2025-01-02'),
    5000,
    450,
    'Test Receipt Linked',
    'Bhini Naturals',
    'gift:neem oatmilk',
  ];
  y25.getRow(3).values = [
    d('2025-01-03'),
    5001,
    300,
    'Test Receipt Person',
    'Bhini Naturals',
  ];
  y25.getRow(4).values = [
    d('2025-01-04'),
    5002,
    250,
    'Test Receipt Yellow',
    'Bhini Naturals',
  ];
  y25.getCell('A4').fill = yellow;
  y25.getRow(5).values = [d('2025-01-05'), 5003, 200, null, 'Bhini Naturals'];
  y25.getRow(6).values = [
    d('2025-01-06'),
    5004,
    60000,
    'Test Receipt Big',
    'Bhini Naturals',
  ];
  y25.getRow(7).values = [
    d('2014-01-07'),
    5005,
    150,
    'Test Receipt Oldyear',
    'Bhini Naturals',
  ];
  await monthly.xlsx.writeFile(
    path.join(dir, 'ERP TEST MONTHLY SALES INVESTMENT DATA.xlsx'),
  );

  const sheet = new ExcelJS.Workbook();
  // ignored: workbook has an HDFC tab, so only HDFC is read
  sheet.addWorksheet('investment sheet').getRow(1).values = [
    d('2025-02-01'),
    7777,
    100,
    'Test Receipt Ignored',
  ];
  const hdfc = sheet.addWorksheet('HDFC');
  hdfc.getRow(1).values = ['JANUARY 2025'];
  hdfc.getRow(2).values = [
    d('2025-01-02'),
    5000,
    450,
    'Test Receipt Linked',
    'Bhini Naturals',
  ];
  hdfc.getRow(3).values = [
    d('2025-01-03'),
    5001,
    300,
    'Test Receipt Person',
    'Bhini Naturals',
  ];
  hdfc.getRow(4).values = [
    d('2025-02-10'),
    5006,
    500,
    'Test Receipt Hdfc Only',
    'Bhini Naturals',
  ];
  await sheet.xlsx.writeFile(path.join(dir, 'ERP TEST INVESTMENT SHEET.xlsx'));
}
