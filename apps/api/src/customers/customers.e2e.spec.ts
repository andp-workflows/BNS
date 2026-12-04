import { spawnSync } from 'child_process';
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
import { runHistoryImport } from './history-import/importer';

/**
 * TASK-02 Customers phase A e2e. Gated by TASK02_E2E=1 and run against a
 * disposable database (DATABASE_URL). Synthetic data only.
 */
const describeDatabase =
  process.env.TASK02_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Body<T> = {
  body: {
    data: T;
    message?: string;
    details?: { existingCustomers: { id: string; customerName: string }[] };
  };
};

describeDatabase('Customers phase A (e2e)', () => {
  const prisma = new PrismaClient();
  const ownerEmail = 'task02-owner@example.com';
  const staffEmail = 'task02-staff@example.com';
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let ownerId: string;
  let productId: string;
  let batchId: string;
  let marketDayId: string;
  let mergedTargetId: string;
  let mergedSourceId: string;

  const api = () => request(app.getHttpServer());
  const data = <T>(r: Body<T>) => r.body.data;
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return data<{ accessToken: string }>(r).accessToken;
  }

  async function createCustomer(body: Record<string, unknown>, token = owner) {
    return api().post('/customers').set(as(token)).send(body);
  }

  // TASK-07 O2: price comes from Product Master; unitPrice is no longer sent.
  async function createOrder(customerId: string) {
    const r = await api()
      .post('/orders')
      .set(as(owner))
      .send({
        customerId,
        orderType: 'DIRECT',
        items: [{ productId, quantity: 2 }],
      });
    expect(r.status).toBe(201);
    return data<{ id: string }>(r).id;
  }

  beforeAll(async () => {
    const ownerUser = await prisma.user.create({
      data: {
        fullName: 'Task 02 Owner',
        email: ownerEmail,
        password: await bcrypt.hash(password, 10),
        role: 'ADMIN',
      },
    });
    ownerId = ownerUser.id;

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

    owner = await login(ownerEmail);
    const s = await api()
      .post('/users')
      .set(as(owner))
      .send({ fullName: 'Task 02 Staff', email: staffEmail, password });
    expect(s.status).toBe(201);
    staff = await login(staffEmail);

    const p = await api().post('/products').set(as(owner)).send({
      sku: 'TEST-SOAP-100G',
      productName: 'Test Soap',
      variantOrSize: '100g',
      sellingPrice: 200,
    });
    expect(p.status).toBe(201);
    productId = data<{ id: string }>(p).id;

    const b = await api()
      .post('/batches')
      .set(as(owner))
      .send({
        productId,
        batchNumber: `T02-${Date.now()}`,
        expiryDate: '2030-01-01',
        plannedQuantity: 100,
        batchOwnerId: ownerId,
      });
    expect(b.status).toBe(201);
    batchId = data<{ id: string }>(b).id;

    const inMove = await api()
      .post('/inventory/stock-movements')
      .set(as(owner))
      .send({
        batchId,
        productId,
        movementType: 'IN',
        quantity: 20,
        note: 'opening stock (test)',
      });
    expect(inMove.status).toBe(201);

    const md = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: '2030-03-01', venue: 'Test Venue' });
    expect(md.status).toBe(201);
    marketDayId = data<{ id: string }>(md).id;
  });

  afterAll(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('1. shared phone: same person 409; different person with confirm → 201 + note + possible duplicate', async () => {
    const a = await createCustomer({
      customerName: 'Test Customer A',
      phone: '+91 90000 00001',
    });
    expect(a.status).toBe(201);
    const aId = data<{ id: string; phoneNormalized: string }>(a).id;
    expect(data<{ phoneNormalized: string }>(a).phoneNormalized).toBe(
      '9000000001',
    );

    const dup = await createCustomer({
      customerName: 'Test Customer A',
      phone: '9000000001',
    });
    expect(dup.status).toBe(409);
    const err = dup.body as {
      message: string;
      details: { existingCustomers: { id: string; customerName: string }[] };
    };
    expect(err.message).toContain(aId);
    expect(err.details.existingCustomers).toEqual([
      { id: aId, customerName: 'Test Customer A' },
    ]);

    const bRes = await createCustomer({
      customerName: 'Test Customer B',
      phone: '9000000001',
      confirmDifferentPerson: true,
    });
    expect(bRes.status).toBe(201);
    const b = data<{ id: string; notes: string }>(bRes);
    expect(b.notes).toContain(`[shares phone with ${aId}]`);

    const pd = await api()
      .get(`/customers/${aId}/possible-duplicates`)
      .set(as(owner));
    expect(pd.status).toBe(200);
    expect(data<{ id: string; reason: string }[]>(pd)).toContainEqual(
      expect.objectContaining({ id: b.id, reason: 'SHARED_PHONE' }),
    );
  });

  it('2. staff create/edit; staff merge 403; owner merge 200; merged hidden; profile shows moved orders', async () => {
    const t = await createCustomer(
      { customerName: 'Test Merge Target' },
      staff,
    );
    expect(t.status).toBe(201);
    const targetId = data<{ id: string; createdById: string }>(t).id;

    const edit = await api()
      .patch(`/customers/${targetId}`)
      .set(as(staff))
      .send({ address: 'Synthetic Street 1' });
    expect(edit.status).toBe(200);
    expect(data<{ updatedById: string }>(edit).updatedById).toBeTruthy();

    const s = await createCustomer(
      { customerName: 'Test Merge Source', phone: '9000000099' },
      staff,
    );
    const sourceId = data<{ id: string }>(s).id;
    const orderId = await createOrder(sourceId);

    const staffMerge = await api()
      .post(`/customers/${targetId}/merge`)
      .set(as(staff))
      .send({ sourceId });
    expect(staffMerge.status).toBe(403);

    const merge = await api()
      .post(`/customers/${targetId}/merge`)
      .set(as(owner))
      .send({ sourceId });
    expect(merge.status).toBe(200);

    const list = await api()
      .get('/customers')
      .query({ q: 'Test Merge' })
      .set(as(owner));
    const ids = data<{ items: { id: string }[] }>(list).items.map((c) => c.id);
    expect(ids).toContain(targetId);
    expect(ids).not.toContain(sourceId);

    const profile = await api()
      .get(`/customers/${targetId}/profile`)
      .set(as(owner));
    expect(profile.status).toBe(200);
    const pdata = data<{
      liveOrders: { id: string }[];
      customer: { phone: string };
    }>(profile);
    expect(pdata.liveOrders.map((o) => o.id)).toContain(orderId);
    expect(pdata.customer.phone).toBe('9000000099');
    mergedTargetId = targetId;
    mergedSourceId = sourceId;
  });

  it('3. merge into self → 400; merging an already-merged customer → 409', async () => {
    const targetId = mergedTargetId;
    const sourceId = mergedSourceId;
    const self = await api()
      .post(`/customers/${targetId}/merge`)
      .set(as(owner))
      .send({ sourceId: targetId });
    expect(self.status).toBe(400);
    const again = await api()
      .post(`/customers/${targetId}/merge`)
      .set(as(owner))
      .send({ sourceId });
    expect(again.status).toBe(409);
  });

  it('4. market orders: same phone + same name → same customer; different name → new flagged customer', async () => {
    const mk = (customerName: string) =>
      api().post('/farmer-market/orders').set(as(staff)).send({
        marketDayId,
        orderType: 'WALK_IN',
        customerName,
        customerPhone: '9000000002',
      });

    const o1 = await mk('Walk Test');
    const o2 = await mk('Walk Test');
    const o3 = await mk('Other Person');
    expect([o1.status, o2.status, o3.status]).toEqual([201, 201, 201]);
    const c1 = data<{ customerId: string }>(o1).customerId;
    const c2 = data<{ customerId: string }>(o2).customerId;
    const c3 = data<{ customerId: string }>(o3).customerId;
    expect(c1).toBeTruthy();
    expect(c2).toBe(c1);
    expect(c3).toBeTruthy();
    expect(c3).not.toBe(c1);
    const other = await prisma.customer.findUniqueOrThrow({
      where: { id: c3 },
    });
    expect(other.notes).toContain(`[shares phone with ${c1}]`);

    const noPhone = await api()
      .post('/farmer-market/orders')
      .set(as(staff))
      .send({
        marketDayId,
        orderType: 'WALK_IN',
        customerName: 'No Phone Walker',
      });
    expect(noPhone.status).toBe(201);
    expect(data<{ customerId: string | null }>(noPhone).customerId).toBeNull();
  });

  it('5. GIFT movement with customerId appears in giftsAndSamples; IN with customerId → 400', async () => {
    const c = await createCustomer({ customerName: 'Test Gift Customer' });
    const customerId = data<{ id: string }>(c).id;

    const gift = await api()
      .post('/inventory/stock-movements')
      .set(as(staff))
      .send({
        batchId,
        productId,
        movementType: 'GIFT',
        quantity: 1,
        customerId,
      });
    expect(gift.status).toBe(201);

    const bad = await api()
      .post('/inventory/stock-movements')
      .set(as(owner))
      .send({
        batchId,
        productId,
        movementType: 'IN',
        quantity: 1,
        customerId,
        note: 'correction (test)',
      });
    expect(bad.status).toBe(400);

    const profile = await api()
      .get(`/customers/${customerId}/profile`)
      .set(as(owner));
    const gifts = data<{
      giftsAndSamples: { id: string; movementType: string }[];
    }>(profile).giftsAndSamples;
    expect(gifts).toHaveLength(1);
    expect(gifts[0].movementType).toBe('GIFT');
  });

  // TASK-08 P1: liveDues = the one dues rule (order total − collected + market sale dues).
  it('6. liveDues = order dues (one rule); order-linked pending sale refused; Payment PENDING counted as ordersAwaitingPayment; historical never in liveDues', async () => {
    const c = await createCustomer({ customerName: 'Test Dues Customer' });
    const customerId = data<{ id: string }>(c).id;

    const order1 = await createOrder(customerId);
    const sale = await api().post('/sales').set(as(owner)).send({
      source: 'DIRECT',
      orderId: order1,
      productId,
      quantity: 2,
      paymentStatus: 'PENDING',
      pendingAmount: 400,
    });
    // TASK-08 P5: order dues live on the order's Payment, not on a Sale.
    expect(sale.status).toBe(400);

    let profile = await api()
      .get(`/customers/${customerId}/profile`)
      .set(as(owner));
    let summary = data<{ summary: Record<string, number> }>(profile).summary;
    expect(summary.liveDues).toBe(400); // order1 unpaid: 2 × 200
    expect(summary.ordersAwaitingPayment).toBe(0);

    const order2 = await createOrder(customerId);
    const pay = await api()
      .post('/payments')
      .set(as(owner))
      .send({ orderId: order2, mode: 'PENDING', amount: 0 }); // TASK-08 P3: PENDING ⇒ 0
    expect(pay.status).toBe(201);

    const imp = await prisma.historicalImport.create({
      data: {
        sourceFile: 'synthetic-dues.xlsx',
        sourceSha256: `synthetic-${Date.now()}`,
        marketName: 'Synthetic',
        marketDate: new Date('2025-01-01'),
        status: 'COMMITTED',
        rowCount: 2,
      },
    });
    for (const [i, status, amt] of [
      [1, 'PENDING', 999],
      [2, 'UNKNOWN', 555],
    ] as const) {
      await prisma.historicalOrder.create({
        data: {
          importId: imp.id,
          customerId,
          sourceRef: `synthetic-dues.xlsx!horizontal!R${i}`,
          marketName: 'Synthetic',
          marketDate: new Date('2025-01-01'),
          totalAmount: amt,
          paymentMode: 'UNKNOWN',
          paymentStatus: status,
          totalMismatch: false,
        },
      });
    }

    profile = await api()
      .get(`/customers/${customerId}/profile`)
      .set(as(owner));
    summary = data<{ summary: Record<string, number> }>(profile).summary;
    expect(summary.liveDues).toBe(800); // both orders unpaid; historical excluded
    expect(summary.ordersAwaitingPayment).toBe(1);
    expect(summary.historicalMarkedPending).toBe(999);
    expect(summary.historicalPaymentNotRecorded).toBe(555);
    expect(summary.liveOrderValue).toBe(800);
  });

  it('7. historical import from a synthetic xlsx: preview writes nothing, commit counts, idempotent, live tables untouched', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bhini-t02-'));
    const reportDir = path.join(dir, 'reports');
    await buildSyntheticWorkbook(
      path.join(dir, 'ERP Test Market 1-2-2025.xlsx'),
    );

    const live = async () => ({
      orders: await prisma.order.count(),
      sales: await prisma.sale.count(),
      movements: await prisma.stockMovement.count(),
      payments: await prisma.payment.count(),
    });
    const before = await live();
    const histBefore = await prisma.historicalOrder.count();
    const customersBefore = await prisma.customer.count();

    const preview = await runHistoryImport({
      prisma,
      dir,
      mode: 'preview',
      reportDir,
    });
    expect(preview.totals.dataRows).toBe(4);
    expect(preview.totals.anonymousRows).toBe(1);
    expect(preview.totals.customersToCreate).toBe(3);
    expect(preview.totals.mismatches).toBe(1);
    expect(preview.totals.paymentCounts).toEqual({
      PAID: 2,
      PENDING: 1,
      UNKNOWN: 1,
    });
    expect(await prisma.historicalOrder.count()).toBe(histBefore);
    expect(
      await prisma.historicalImport.count({
        where: { sourceFile: { startsWith: 'ERP' } },
      }),
    ).toBe(0);
    expect(await prisma.customer.count()).toBe(customersBefore);
    await expect(
      fs.stat(path.join(reportDir, 'import-preview.md')),
    ).resolves.toBeTruthy();

    const commit = await runHistoryImport({
      prisma,
      dir,
      mode: 'commit',
      reportDir,
    });
    expect(commit.totals.inserted).toEqual({
      orders: 4,
      lines: 5,
      customers: 3,
    });
    expect(await prisma.historicalOrder.count()).toBe(histBefore + 4);
    expect(await prisma.customer.count()).toBe(customersBefore + 3);
    const anon = await prisma.historicalOrder.findFirstOrThrow({
      where: { sourceRef: 'ERP Test Market 1-2-2025.xlsx!horizontal!R4' },
      include: { lines: true },
    });
    expect(anon.customerId).toBeNull();
    expect(anon.lines).toHaveLength(0);
    const mismatch = await prisma.historicalOrder.findFirstOrThrow({
      where: { sourceRef: 'ERP Test Market 1-2-2025.xlsx!horizontal!R5' },
    });
    expect(mismatch.totalMismatch).toBe(true);
    expect(Number(mismatch.totalAmount)).toBe(500);

    const again = await runHistoryImport({
      prisma,
      dir,
      mode: 'commit',
      reportDir,
    });
    expect(again.files[0].status).toBe('already imported');
    expect(again.totals.inserted.orders).toBe(0);
    expect(await prisma.historicalOrder.count()).toBe(histBefore + 4);

    expect(
      await prisma.historicalOrderLine.count({
        where: { productId: { not: null } },
      }),
    ).toBe(0);
    expect(await live()).toEqual(before);
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('8. migration backfill on a disposable DB at the previous migration', async () => {
    const base = process.env.DATABASE_URL!.replace(/\/[^/?]+(\?.*)?$/, '');
    const dbName = `bhini_task02_mig_${Date.now()}`;
    const admin = new PrismaClient({
      datasources: { db: { url: `${base}/postgres` } },
    });
    await admin.$executeRawUnsafe(`CREATE DATABASE ${dbName}`);
    const url = `${base}/${dbName}`;
    const apiRoot = path.resolve(__dirname, '../..');
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bhini-t02-mig-'));
    const migSrc = path.join(apiRoot, 'prisma', 'migrations');
    const newMigration = '2026111600000_customers_phase_a';

    const deploy = () => {
      const cmd =
        process.platform === 'win32'
          ? {
              c: process.env.ComSpec ?? 'cmd.exe',
              a: [
                '/d',
                '/s',
                '/c',
                `"pnpm exec prisma migrate deploy --schema "${path.join(tmp, 'schema.prisma')}""`,
              ],
            }
          : {
              c: 'pnpm',
              a: [
                'exec',
                'prisma',
                'migrate',
                'deploy',
                '--schema',
                path.join(tmp, 'schema.prisma'),
              ],
            };
      return spawnSync(cmd.c, cmd.a, {
        cwd: apiRoot,
        env: { ...process.env, DATABASE_URL: url },
        encoding: 'utf8',
        windowsVerbatimArguments: true,
      });
    };

    try {
      await fs.copyFile(
        path.join(apiRoot, 'prisma', 'schema.prisma'),
        path.join(tmp, 'schema.prisma'),
      );
      await fs.mkdir(path.join(tmp, 'migrations'));
      for (const entry of await fs.readdir(migSrc)) {
        // Only migrations BEFORE the phase A migration (plus migration_lock.toml).
        if (/^\d/.test(entry) && entry >= newMigration) continue;
        await fs.cp(
          path.join(migSrc, entry),
          path.join(tmp, 'migrations', entry),
          { recursive: true },
        );
      }
      const first = deploy();
      if (first.status !== 0) console.error(first.stdout, first.stderr);
      expect(first.status).toBe(0);

      const db = new PrismaClient({ datasources: { db: { url } } });
      await db.$executeRawUnsafe(
        `INSERT INTO "public"."customers" (id, "customerName", phone, "createdAt", "updatedAt") VALUES
         ('mig-old', 'Test Old', '+91 90000 00077', now() - interval '1 day', now()),
         ('mig-new', 'Test New', '09000000077', now(), now())`,
      );

      // Then the phase A migration and everything after it.
      for (const entry of await fs.readdir(migSrc)) {
        if (!/^\d/.test(entry) || entry < newMigration) continue;
        await fs.cp(
          path.join(migSrc, entry),
          path.join(tmp, 'migrations', entry),
          { recursive: true },
        );
      }
      const second = deploy();
      if (second.status !== 0) console.error(second.stdout, second.stderr);
      expect(second.status).toBe(0);

      const rows = await db.$queryRawUnsafe<
        { id: string; phoneNormalized: string | null }[]
      >(`SELECT id, "phoneNormalized" FROM "public"."customers" ORDER BY id`);
      // Phone is not unique: both rows are backfilled; the migration cannot fail on duplicates.
      expect(rows).toEqual([
        { id: 'mig-new', phoneNormalized: '9000000077' },
        { id: 'mig-old', phoneNormalized: '9000000077' },
      ]);
      await db.$disconnect();
    } finally {
      await admin.$executeRawUnsafe(
        `DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`,
      );
      await admin.$disconnect();
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});

/**
 * Synthetic sheet: R1 title, R2 header, R3 named (PAID), R4 anonymous,
 * R5 named with mismatched total, R6 named without phone (PENDING), R7 column totals.
 */
export async function buildSyntheticWorkbook(file: string) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet('Summary').getRow(1).values = ['ignored'];
  const ws = wb.addWorksheet('Horzontal');
  const rows: (string | number | null)[][] = [
    ['Synthetic market sheet'],
    [
      'Sr.No.',
      'Name',
      'Contact Number',
      'Pick-Up Point',
      '[Neem Comb: ₹150]',
      'SOAP [Rose Soap 100g: ₹120]',
      'Total',
      'Payment',
    ],
    [1, 'Test Customer H1', 9000000011, 'Point A', 1, 2, 390, 'Recd GPay'],
    [2, null, null, null, 1, null, 150, null],
    [3, 'Test Customer H3', '+91 90000 00013', null, 1, 1, 500, 'cash'],
    [4, 'Test Customer H2', null, 'Point B', 2, null, 300, 'pending'],
    [null, null, null, null, 5, 3, 1340, null],
  ];
  rows.forEach((values, i) => {
    ws.getRow(i + 1).values = values;
  });
  await wb.xlsx.writeFile(file);
}
