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

/** TASK-27 orders, invoices, payments, shipping. TASK27O_E2E=1, disposable database, made-up data. */
const describeDatabase =
  process.env.TASK27O_E2E === '1' ? describe : describe.skip;
jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => String((r.body as { message?: unknown }).message);
interface Order {
  id: string;
  status: string;
  total: number;
  collected: number;
  due: number;
  paymentStatus: string;
  invoiceStatus: string;
}
interface Payment {
  id: string;
  mode: string;
  amount: string;
  pendingAmount: string | null;
  pendingMode: string | null;
  reference: string | null;
}

describeDatabase('TASK-27 orders and invoices (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  let app: INestApplication<App>;
  let token: string;
  let productId: string;
  let customerId: string;
  let laterId: string;

  const send = (
    method: 'get' | 'post' | 'patch',
    path: string,
    data?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set({ Authorization: `Bearer ${token}` })
      .send(data);
  const ok = async <T>(r: request.Test): Promise<T> => {
    const res = await r;
    if (res.status >= 400) throw new Error(`${res.status} ${message(res)}`);
    return body<T>(res);
  };
  const order = (extra: object = {}, customer = customerId) =>
    ok<Order>(
      send('post', '/orders', {
        customerId: customer,
        orderType: 'DIRECT',
        items: [{ productId, quantity: 2 }],
        ...extra,
      }),
    );
  const get = (id: string) => ok<Order>(send('get', `/orders/${id}`));
  const invoice = (orderId: string) =>
    ok<{ id: string; invoiceNumber: string }>(
      send('post', '/invoices', { orderId }),
    );
  const csv = async (path: string) => {
    const r = await send('get', path).buffer();
    return r.text || (r.body as Buffer).toString();
  };
  /** The lines written on the PDF. */
  const pdfLines = async (id: string) => {
    const lines: string[] = [];
    const proto = PDFDocument.prototype as unknown as {
      text: (t: string, ...rest: unknown[]) => unknown;
    };
    const real = proto.text;
    const spy = jest.spyOn(proto, 'text').mockImplementation(function (
      this: unknown,
      t: string,
      ...rest: unknown[]
    ) {
      lines.push(String(t));
      return real.call(this, t, ...rest);
    });
    const r = await send('get', `/invoices/${id}/pdf`);
    spy.mockRestore();
    expect(r.status).toBe(200);
    return lines;
  };

  beforeAll(async () => {
    await prisma.user.create({
      data: {
        fullName: 'Test Owner',
        email: 't27o@example.com',
        password: await bcrypt.hash(password, 10),
        role: 'ADMIN',
      },
    });
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    await app.init();
    token = body<{ accessToken: string }>(
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 't27o@example.com', password }),
    ).accessToken;
    productId = (
      await ok<{ id: string }>(
        send('post', '/products', {
          sku: 'T27-O',
          productName: 'Test Soap',
          variantOrSize: '100g',
          sellingPrice: 250,
        }),
      )
    ).id;
    customerId = (
      await ok<{ id: string }>(
        send('post', '/customers', {
          customerName: 'Asha Test',
          phone: '9000000001',
        }),
      )
    ).id;
    laterId = (
      await ok<{ id: string }>(
        send('post', '/customers', {
          customerName: 'Bela Test',
          phone: '9000000002',
          paysAfterDelivery: true,
        }),
      )
    ).id;
  });
  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  it('A-INV + A-PEND save and confirm → invoice with no payment → not received yet (UPI) → mark received', async () => {
    const draft = await order();
    expect(draft.status).toBe('PENDING');
    const early = await send('post', '/invoices', { orderId: draft.id });
    expect(message(early)).toBe(
      'Confirm this order first, then create its invoice.',
    );
    const o = await order({ confirm: true });
    expect(o.status).toBe('CONFIRMED');
    const inv = await invoice(o.id);
    let lines = await pdfLines(inv.id);
    expect(lines).toEqual(
      expect.arrayContaining([
        'Total Rs. 500.00',
        'Paid Rs. 0.00',
        'Balance due Rs. 500.00',
        'Payment due',
      ]),
    );
    expect(lines.some((l) => /Shipping|Paid by/.test(l))).toBe(false);
    const record = (d: object) =>
      send('post', '/payments/record', { orderId: o.id, ...d });
    const p = await ok<Payment>(record({ received: false, mode: 'UPI' }));
    expect([Number(p.amount), Number(p.pendingAmount), p.pendingMode]).toEqual([
      0,
      500,
      'UPI',
    ]);
    // Expected money is due, never paid.
    expect(await get(o.id)).toMatchObject({
      collected: 0,
      due: 500,
      paymentStatus: 'UNPAID',
    });
    const dues = await ok<{
      rows: { orderId: string; due: number; expected: unknown }[];
    }>(send('get', '/payments/dues'));
    expect(dues.rows.find((r) => r.orderId === o.id)).toMatchObject({
      due: 500,
      expected: { amount: 500, mode: 'UPI' },
    });
    const over = await record({ received: true, amount: 501, mode: 'UPI' });
    expect([over.status, message(over)]).toEqual([
      400,
      '₹501 is more than the balance due, ₹500.',
    ]);
    await ok(record({ received: true, amount: 200, mode: 'BANK_TRANSFER' }));
    expect(await get(o.id)).toMatchObject({
      collected: 200,
      due: 300,
      paymentStatus: 'PARTIAL',
    });
    const done = await ok<Payment>(
      record({
        received: true,
        mode: 'UPI',
        reference: 'TEST-REF-1',
        paymentDate: '2026-12-27',
      }),
    );
    expect([Number(done.amount), done.pendingAmount, done.reference]).toEqual([
      500,
      null,
      'TEST-REF-1',
    ]);
    const again = await record({ received: true });
    expect([again.status, message(again)]).toEqual([
      409,
      'This order is already paid in full.',
    ]);
    lines = await pdfLines(inv.id);
    expect(lines).toEqual(
      expect.arrayContaining(['Paid in full', 'Paid by UPI']),
    );
    const log = await prisma.auditLog.findMany({
      where: { entityType: 'Payment', entityId: done.id },
    });
    expect(log).toHaveLength(3);
  });

  it('A-SHIP shipping on the order, in Record payment, after the invoice: total, invoice line, dues, exports', async () => {
    const o = await order({ confirm: true, shippingCharge: 80 });
    expect([o.total, o.due]).toEqual([580, 580]);
    const inv = await invoice(o.id);
    expect(await pdfLines(inv.id)).toEqual(
      expect.arrayContaining([
        'Items Rs. 500.00',
        'Shipping Rs. 80.00',
        'Total Rs. 580.00',
      ]),
    );
    const ask = await send('patch', `/orders/${o.id}/shipping`, {
      amount: 120,
    });
    expect([ask.status, message(ask)]).toEqual([
      409,
      `This order already has invoice ${inv.invoiceNumber}. Update the invoice?`,
    ]);
    await ok(
      send('patch', `/orders/${o.id}/shipping`, {
        amount: 120,
        updateInvoice: true,
      }),
    );
    expect((await get(o.id)).total).toBe(620);
    expect(await prisma.invoice.count({ where: { orderId: o.id } })).toBe(1);
    expect(await pdfLines(inv.id)).toContain('Shipping Rs. 120.00');
    // The second way in: inside Record payment.
    const q = await order({ confirm: true });
    await ok(
      send('post', '/payments/record', {
        orderId: q.id,
        received: true,
        mode: 'UPI',
        shippingCharge: 50,
      }),
    );
    expect(await get(q.id)).toMatchObject({
      total: 550,
      collected: 550,
      paymentStatus: 'PAID',
    });
    const less = await send('patch', `/orders/${q.id}/shipping`, { amount: 0 });
    expect(message(less)).toContain('already received');
    const dues = await ok<{ rows: { orderId: string; due: number }[] }>(
      send('get', '/payments/dues'),
    );
    expect(dues.rows.find((r) => r.orderId === o.id)?.due).toBe(620);
    expect(dues.rows.some((r) => r.orderId === q.id)).toBe(false);
    const orders = await csv('/reports/export/orders/csv');
    expect(orders.split('\n')[0]).toContain('Shipping Charge,Order Total');
    expect(orders).toMatch(new RegExp(`${o.id}.*,120,620`));
    const invoices = await csv('/reports/export/invoices/csv');
    expect(invoices).toMatch(
      new RegExp(`${inv.invoiceNumber}.*,620,0,620,UNPAID,120`),
    );
  });

  it('A-LATER a customer who pays after delivery: the invoice says so, and Dues can group them', async () => {
    const o = await order({ confirm: true }, laterId);
    const inv = await invoice(o.id);
    expect(await pdfLines(inv.id)).toContain('Payment due after delivery');
    const dues = await ok<{
      customerTotals: { customerId: string; paysAfterDelivery: boolean }[];
    }>(send('get', '/payments/dues'));
    expect(
      dues.customerTotals.map((c) => [c.customerId, c.paysAfterDelivery]),
    ).toEqual(
      expect.arrayContaining([
        [laterId, true],
        [customerId, false],
      ]),
    );
  });
});
