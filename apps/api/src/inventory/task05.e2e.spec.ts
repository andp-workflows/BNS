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

/**
 * TASK-05 e2e (BRD 10.3 gaps): stock-movement rules and stock/movement exports.
 * Gated by TASK05_E2E=1 on a disposable DATABASE_URL. Synthetic data only.
 */
const describeDatabase =
  process.env.TASK05_E2E === '1' ? describe : describe.skip;

jest.setTimeout(120_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => String((r.body as { message?: unknown }).message);

describeDatabase('TASK-05 inventory movement rules and exports (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let productId: string;
  let batchId: string;

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  const move = (token: string, extra: Record<string, unknown>) =>
    api()
      .post('/inventory/stock-movements')
      .set(as(token))
      .send({ batchId, productId, quantity: 1, ...extra });

  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }

  /** Header row of an xlsx response. */
  async function excelHeader(r: Res) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.body as ExcelJS.Buffer);
    const values = wb.worksheets[0].getRow(1).values as unknown[];
    return values.filter((v) => typeof v === 'string');
  }

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 05 Owner',
        email: 'task05-owner@example.com',
        password: await bcrypt.hash(password, 10),
        role: 'ADMIN',
      },
    });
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
    owner = await login('task05-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 05 Staff',
      email: 'task05-staff@example.com',
      password,
    });
    staff = await login('task05-staff@example.com');

    const p = await api().post('/products').set(as(owner)).send({
      sku: 'TEST-T05-TOOTHBRUSH',
      productName: 'Test Toothbrush',
      variantOrSize: 'piece',
      sellingPrice: 70,
    });
    productId = body<{ id: string }>(p).id;
    const b = await api().post('/batches').set(as(owner)).send({
      productId,
      batchNumber: 'T05-LOT-1',
      expiryDate: '2029-03-31',
      plannedQuantity: 50,
      batchOwnerId: o.id,
    });
    batchId = body<{ id: string }>(b).id;
  });

  afterAll(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('B2 IN: Owner with a note only (Staff 403, no note 400)', async () => {
    expect(
      (await move(staff, { movementType: 'IN', note: 'opening stock' })).status,
    ).toBe(403);
    const noNote = await move(owner, { movementType: 'IN' });
    expect(noNote.status).toBe(400);
    const ok = await move(owner, {
      movementType: 'IN',
      quantity: 20,
      note: 'opening stock',
    });
    expect(ok.status).toBe(201);
  });

  it('B2 ADJUSTMENT → 400 "not supported"', async () => {
    const r = await move(owner, { movementType: 'ADJUSTMENT', note: 'x' });
    expect(r.status).toBe(400);
    expect(message(r)).toContain('not supported');
  });

  it('B2 RETURN requires a note', async () => {
    expect((await move(staff, { movementType: 'RETURN' })).status).toBe(400);
    expect(
      (
        await move(staff, {
          movementType: 'RETURN',
          note: 'customer returned unopened',
        })
      ).status,
    ).toBe(201);
    expect((await move(staff, { movementType: 'OUT' })).status).toBe(201);
  });

  it('B3 stock exports (CSV + Excel) carry batch number, expiry, user name and timestamp', async () => {
    const csv = await api().get('/reports/export/stock/csv').set(as(owner));
    expect(csv.status).toBe(200);
    const header = csv.text.split('\n')[0];
    for (const col of [
      'Batch Number',
      'Expiry Date',
      'Batch Owner',
      'Updated At',
    ]) {
      expect(header).toContain(col);
    }
    expect(csv.text).toMatch(/T05-LOT-1[^\n]*2029-03-31[^\n]*Task 05 Owner/);

    const xlsx = await api()
      .get('/reports/export/stock/excel')
      .set(as(owner))
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(xlsx.status).toBe(200);
    expect(await excelHeader(xlsx)).toEqual(
      expect.arrayContaining([
        'Batch Number',
        'Expiry Date',
        'Batch Owner',
        'Updated At',
      ]),
    );
  });

  it('B3 movement exports (CSV + Excel) carry batch number, expiry, user name and timestamp', async () => {
    const csv = await api()
      .get('/reports/export/inventory-movements/csv')
      .set(as(owner));
    expect(csv.status).toBe(200);
    const header = csv.text.split('\n')[0];
    for (const col of [
      'Batch Number',
      'Batch Expiry',
      'User Name',
      'Created At',
    ]) {
      expect(header).toContain(col);
    }
    expect(csv.text).toMatch(/T05-LOT-1[^\n]*2029-03-31[^\n]*Task 05 Staff/);

    const xlsx = await api()
      .get('/reports/export/inventory-movements/excel')
      .set(as(owner))
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(xlsx.status).toBe(200);
    expect(await excelHeader(xlsx)).toEqual(
      expect.arrayContaining([
        'Batch Number',
        'Batch Expiry',
        'User Name',
        'Created At',
      ]),
    );
  });
});
