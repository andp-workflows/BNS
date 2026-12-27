import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';

/**
 * TASK-18 audit: BRD lines that were built but had no API test of their own.
 * Gated by TASK18_E2E=1 on a disposable DATABASE_URL. Synthetic data only.
 */
const describeDatabase =
  process.env.TASK18_E2E === '1' ? describe : describe.skip;

jest.setTimeout(120_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
type Page = { items: { id: string; customerName: string }[] };

describeDatabase('TASK-18 audit (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let customerId: string;
  let marketDayId: string;

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  const get = (path: string, t = owner) => api().get(path).set(as(t));
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  const found = async (q: string) =>
    body<Page>(
      await get(`/customers?q=${encodeURIComponent(q)}`, staff),
    ).items.map((c) => c.customerName);

  beforeAll(async () => {
    await prisma.user.create({
      data: {
        fullName: 'Task 18 Owner',
        email: 'task18-owner@example.com',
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
    owner = await login('task18-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 18 Staff',
      email: 'task18-staff@example.com',
      password,
    });
    staff = await login('task18-staff@example.com');
    for (const [customerName, phone] of [
      ['Synthetic Lata', '9000018001'],
      ['Synthetic Uma', '9000018002'],
    ]) {
      const r = await api()
        .post('/customers')
        .set(as(staff))
        .send({ customerName, phone });
      expect(r.status).toBe(201);
      customerId ??= body<{ id: string }>(r).id;
    }
    const p = await api().post('/products').set(as(owner)).send({
      sku: 'TEST-T18',
      productName: 'Test T18',
      variantOrSize: '25g',
      category: 'Test category',
      sellingPrice: 100,
    });
    expect(p.status).toBe(201);
    const d = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: '2031-08-01', venue: 'Test Venue' });
    marketDayId = body<{ id: string }>(d).id;
  });

  afterAll(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('A1 (BRD 10.5) customers are found by name and by contact', async () => {
    expect(await found('lata')).toEqual(['Synthetic Lata']);
    expect(await found('9000018002')).toEqual(['Synthetic Uma']);
    expect((await found('Synthetic')).sort()).toEqual([
      'Synthetic Lata',
      'Synthetic Uma',
    ]);
    expect(await found('nobody-here')).toEqual([]);
  });

  it('A2 (BRD 10.5) Staff write a customer note; it is kept and shown', async () => {
    const r = await api()
      .patch(`/customers/${customerId}`)
      .set(as(staff))
      .send({ notes: 'Prefers morning delivery (test)' });
    expect(r.status).toBe(200);
    const again = await get(`/customers/${customerId}`, staff);
    expect(body<{ notes: string }>(again).notes).toBe(
      'Prefers morning delivery (test)',
    );
  });

  it('A3 (BRD 10.15) settings list categories, payment modes and roles; Staff cannot change them', async () => {
    const r = await get('/settings', staff);
    expect(r.status).toBe(200);
    expect(body<object>(r)).toMatchObject({
      paymentModes: ['UPI', 'BANK_TRANSFER', 'HDFC', 'CASH', 'PENDING'],
      roles: [
        { role: 'ADMIN', label: 'Owner' },
        { role: 'EMPLOYEE', label: 'Staff' },
      ],
      productCategories: ['Test category'],
    });
    const no = await api()
      .patch('/settings')
      .set(as(staff))
      .send({ lowStockThreshold: 1 });
    expect(no.status).toBe(403);
  });

  it('A4 (BRD 10.1) every dashboard export shortcut answers the Owner with a file and refuses Staff', async () => {
    for (const path of [
      '/reports/export/orders/csv',
      '/reports/export/payments/csv',
      '/reports/export/stock/csv',
      `/reports/export/market-day/${marketDayId}/csv`,
      `/reports/export/day-close/${marketDayId}/csv`,
      '/reports/export/incentive-summary/csv?groupBy=employee&from=2031-01-01&to=2031-12-31',
    ]) {
      const r = await get(path);
      expect([path, r.status]).toEqual([path, 200]);
      expect(String(r.headers['content-type'])).toContain('csv');
      expect((await get(path, staff)).status).toBe(403);
    }
  });

  it('A5 (BRD 10.18) the incentive summary counts work; no formula is assumed and no money is shown', async () => {
    const p = body<{ id: string }[]>(await get('/products'))[0];
    const me = body<{ id: string }>(await get('/users/me', staff));
    const made = await api().post('/batches').set(as(staff)).send({
      productId: p.id,
      batchNumber: 'TEST-T18-1',
      expiryDate: '2035-01-01',
      plannedQuantity: 5,
      batchOwnerId: me.id,
    });
    expect(made.status).toBe(201);
    const r = await get(
      '/reports/incentive-summary?groupBy=employee&from=2020-01-01&to=2035-12-31',
    );
    expect(r.status).toBe(200);
    const s = body<{
      incentiveFormula: string;
      rows: { key: string; counts: Record<string, number> }[];
    }>(r);
    expect(s.incentiveFormula).toContain('not configured');
    const mine = s.rows.find((x) => x.key === me.id);
    expect(mine?.counts.BATCH_CREATED).toBe(1);
    expect(Object.keys(mine ?? {}).sort()).toEqual([
      'counts',
      'key',
      'label',
      'orderUnits',
      'stockQty',
      'total',
      'unitsPacked',
    ]);
  });
});
