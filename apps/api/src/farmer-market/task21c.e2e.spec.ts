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
 * TASK-21 WP-C: every market sale keeps the unit price it was sold at. Sell, change the
 * product price: past values (sales by product, customer history, daily summary, sales
 * CSV, dues) do not move; new sales use the new price. Gated by TASK21C_E2E=1 on a
 * disposable DATABASE_URL. Synthetic data only.
 */
const describeDatabase =
  process.env.TASK21C_E2E === '1' ? describe : describe.skip;

jest.setTimeout(180_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const DAY = '2031-10-05';

describeDatabase('TASK-21 WP-C sale price kept on market lines (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  const id: Record<string, string> = {};

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  const walkIn = (quantity: number, payment: Record<string, unknown>) =>
    api()
      .post(`/farmer-market/market-days/${id.day}/walk-in`)
      .set(as(staff))
      .send({
        customerName: 'Synthetic Meera',
        customerPhone: '9000002101',
        lines: [{ productId: id.product, batchId: id.batch, quantity }],
        payment,
      });
  type ByProduct = {
    rows: { productId: string; market: number; marketValue: number }[];
  };
  type History = {
    rows: { customerName: string; marketUnits: number; marketValue: number }[];
  };
  type Daily = {
    markets: { marketDayId: string; soldUnits: number; soldValue: number }[];
  };
  async function figures() {
    const sbp = body<ByProduct>(
      await api().get('/reports/sales-by-product').set(as(owner)),
    ).rows.find((r) => r.productId === id.product)!;
    const ch = body<History>(
      await api().get('/reports/customer-history').set(as(owner)),
    ).rows.find((r) => r.customerName === 'Synthetic Meera')!;
    const daily = body<Daily>(
      await api().get(`/reports/daily-summary?date=${DAY}`).set(as(owner)),
    ).markets.find((m) => m.marketDayId === id.day)!;
    const dues = body<{ totalDue: number }>(
      await api().get(`/payments/dues?marketDayId=${id.day}`).set(as(owner)),
    ).totalDue;
    const csv = (
      await api().get('/reports/export/sales/csv').set(as(owner))
    ).text
      .split('\n')
      .filter((l) => l.includes(id.product));
    return {
      market: sbp.market,
      marketValue: sbp.marketValue,
      historyUnits: ch.marketUnits,
      historyValue: ch.marketValue,
      soldUnits: daily.soldUnits,
      soldValue: daily.soldValue,
      dues,
      csvLines: csv.length,
    };
  }

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 21C Owner',
        email: 'task21c-owner@example.com',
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
    owner = await login('task21c-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 21C Staff',
      email: 'task21c-staff@example.com',
      password,
    });
    staff = await login('task21c-staff@example.com');
    const p = await api().post('/products').set(as(owner)).send({
      sku: 'TEST-T21C-A',
      productName: 'Synthetic Price Oil',
      variantOrSize: '50 ml',
      sellingPrice: 100,
      packWeightValue: 50,
      packWeightUnit: 'ML',
    });
    expect(p.status).toBe(201);
    id.product = body<{ id: string }>(p).id;
    const b = await api().post('/batches').set(as(owner)).send({
      productId: id.product,
      batchNumber: 'T21C-1',
      expiryDate: '2033-12-31',
      plannedQuantity: 20,
      batchOwnerId: id.owner,
    });
    id.batch = body<{ id: string }>(b).id;
    await api().post('/inventory/stock-movements').set(as(owner)).send({
      batchId: id.batch,
      productId: id.product,
      movementType: 'IN',
      quantity: 20,
      note: 'opening stock (test)',
    });
    const d = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: DAY, venue: 'Synthetic Venue 21C' });
    id.day = body<{ id: string }>(d).id;
  });

  afterAll(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('C1 a pre-order line keeps the price it was taken at', async () => {
    const o = await api().post('/farmer-market/orders').set(as(staff)).send({
      marketDayId: id.day,
      orderType: 'PRE_ORDER',
      customerName: 'Synthetic Pre 21C',
    });
    const i = await api()
      .post('/farmer-market/order-items')
      .set(as(staff))
      .send({
        orderId: body<{ id: string }>(o).id,
        productId: id.product,
        quantity: 2,
      });
    expect(i.status).toBe(201);
    const item = await prisma.farmerMarketOrderItem.findUniqueOrThrow({
      where: { id: body<{ id: string }>(i).id },
    });
    expect(Number(item.unitPrice)).toBe(100);
  });

  it('C2 walk-ins store ₹100; a price change to ₹150 leaves past values alone; new sales use ₹150', async () => {
    expect(
      (
        await api().post('/farmer-market/market-stocks').set(as(staff)).send({
          marketDayId: id.day,
          productId: id.product,
          batchId: id.batch,
          quantitySent: 10,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await api()
          .patch(`/farmer-market/market-days/${id.day}/status`)
          .set(as(owner))
          .send({ status: 'LOCKED' })
      ).status,
    ).toBe(200);
    expect((await walkIn(2, { status: 'PAID', mode: 'CASH' })).status).toBe(
      201,
    );
    const later = await walkIn(1, { status: 'PENDING' });
    expect(later.status).toBe(201);
    expect(body<{ total: number }>(later).total).toBe(100);

    const sales = await prisma.sale.findMany({
      where: { productId: id.product, source: 'FARMER_MARKET' },
    });
    expect(sales.map((s) => Number(s.unitPrice))).toEqual([100, 100]);
    const before = await figures();
    expect(before).toEqual({
      market: 3,
      marketValue: 300,
      historyUnits: 3,
      historyValue: 300,
      soldUnits: 3,
      soldValue: 300,
      dues: 100,
      csvLines: 2,
    });

    const up = await api()
      .patch(`/products/${id.product}`)
      .set(as(owner))
      .send({ sellingPrice: 150 });
    expect(up.status).toBe(200);
    expect(await figures()).toEqual(before);

    const next = await walkIn(1, { status: 'PAID', mode: 'UPI' });
    expect(body<{ total: number }>(next).total).toBe(150);
    const after = await figures();
    expect(after).toMatchObject({
      market: 4,
      marketValue: 450,
      historyValue: 450,
      soldValue: 450,
      dues: 100,
      csvLines: 3,
    });
    const csv = (await api().get('/reports/export/sales/csv').set(as(owner)))
      .text;
    expect(csv.split('\n')[0]).toMatch(/Unit Price,Line Value$/);
  });

  it('C3 a sale row with no stored price (from before the migration) falls back to the product price', async () => {
    const s = await prisma.sale.findFirstOrThrow({
      where: { productId: id.product, paymentStatus: 'PENDING' },
    });
    await prisma.sale.update({
      where: { id: s.id },
      data: { unitPrice: null },
    });
    const f = await figures();
    expect(f.marketValue).toBe(200 + 150 + 150);
    await prisma.sale.update({ where: { id: s.id }, data: { unitPrice: 100 } });
  });
});
