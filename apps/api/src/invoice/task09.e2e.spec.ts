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
import { InvoiceService } from './services/invoice.service';
import { packLinesFrom } from '../packaging/pack-lines.testing';

/**
 * TASK-09 Invoices / Packaging / Dispatch e2e (BRD v1.2 §10.7, §10.9, §10.10).
 * Gated by TASK09_E2E=1 on a disposable DATABASE_URL. Synthetic data only.
 */
const describeDatabase =
  process.env.TASK09_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => {
  const m = (r.body as { message?: unknown }).message;
  return typeof m === 'string' ? m : JSON.stringify(m ?? '');
};
const istYear = Number(
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
  }).format(new Date()),
);
const BUSINESS = [
  'BUSINESS_ADDRESS',
  'BUSINESS_PHONE',
  'BUSINESS_EMAIL',
  'BUSINESS_GSTIN',
] as const;

describeDatabase('TASK-09 Invoices / Packaging / Dispatch (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  const log: string[] = [];
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let productId: string;
  let customerId: string;
  let movementsAfterSetup = 0;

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
  const note = (id: string, label: string, expected: string, actual: string) =>
    log.push(`| ${id} | ${label} | ${expected} | — | ${actual} |`);
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  /** 2 × ₹500 = ₹1000. */
  async function newOrder(orderType: 'DIRECT' | 'WEBSITE' = 'DIRECT') {
    const r = await api()
      .post('/orders')
      .set(as(staff))
      .send({ customerId, orderType, items: [{ productId, quantity: 2 }] });
    expect(r.status).toBe(201);
    return body<{ id: string }>(r).id;
  }
  const status = (id: string, s: string) =>
    api().patch(`/orders/${id}/status`).set(as(staff)).send({ status: s });
  const pay = (orderId: string, amount: number) =>
    api()
      .post('/payments')
      .set(as(staff))
      .send({ orderId, mode: 'CASH', amount });
  const invoice = (orderId: string) =>
    api().post('/invoices').set(as(staff)).send({ orderId });
  async function confirmedPaid(
    amount = 1000,
    orderType: 'DIRECT' | 'WEBSITE' = 'DIRECT',
  ) {
    const id = await newOrder(orderType);
    if (amount > 0) expect((await pay(id, amount)).status).toBe(201);
    expect((await status(id, 'CONFIRMED')).status).toBe(200);
    return id;
  }
  async function packReady(orderId: string) {
    const pk = await api().post('/packagings').set(as(staff)).send({ orderId });
    const packagingId = body<{ id: string }>(pk).id;
    expect(
      (
        await api()
          .patch(`/packagings/${packagingId}/status`)
          .set(as(staff))
          .send({
            status: 'PACKED',
            lines: packLinesFrom(
              await api()
                .get(`/packagings/${packagingId}/batch-options`)
                .set(as(staff)),
            ),
          })
      ).status,
    ).toBe(200);
    const d = await api().post('/dispatches').set(as(staff)).send({ orderId });
    const dispatchId = body<{ id: string }>(d).id;
    expect(
      (
        await api()
          .patch(`/dispatches/${dispatchId}/status`)
          .set(as(staff))
          .send({ status: 'READY' })
      ).status,
    ).toBe(200);
    return { packagingId, dispatchId };
  }
  const dispatchTo = (dispatchId: string, s: string, notes?: string) =>
    api()
      .patch(`/dispatches/${dispatchId}/status`)
      .set(as(staff))
      .send({ status: s, ...(notes !== undefined ? { notes } : {}) });

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 09 Owner',
        email: 'task09-owner@example.com',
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
    owner = await login('task09-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 09 Staff',
      email: 'task09-staff@example.com',
      password,
    });
    staff = await login('task09-staff@example.com');
    const p = await api().post('/products').set(as(owner)).send({
      sku: 'TEST-T09-OIL-50G',
      productName: 'Test Oil',
      variantOrSize: '50g',
      sellingPrice: 500,
      packWeightValue: 50,
      packWeightUnit: 'G',
    });
    productId = body<{ id: string }>(p).id;
    const lot = await api().post('/batches').set(as(owner)).send({
      productId,
      batchNumber: 'T09-LOT',
      expiryDate: '2032-12-31',
      plannedQuantity: 30,
      batchOwnerId: o.id,
    });
    await api()
      .post('/inventory/stock-movements')
      .set(as(owner))
      .send({
        batchId: body<{ id: string }>(lot).id,
        productId,
        movementType: 'IN',
        quantity: 30,
        note: 'opening stock (test)',
      });
    const c = await api()
      .post('/customers')
      .set(as(owner))
      .send({ customerName: 'Test Invoice Customer' });
    customerId = body<{ id: string }>(c).id;
    for (const k of BUSINESS) delete process.env[k];
    movementsAfterSetup = await prisma.stockMovement.count();
  });

  afterAll(async () => {
    if (process.env.TASK09_API_LOG) {
      await fs.writeFile(
        process.env.TASK09_API_LOG,
        `# TASK-09 API log (e2e, synthetic data, disposable DB)\n\nNo tokens or passwords recorded.\n\n| ID | METHOD path | expected | actual | note |\n| --- | --- | --- | --- | --- |\n${log.join('\n')}\n`,
      );
    }
    for (const k of BUSINESS) delete process.env[k];
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('E1 per-year numbers; parallel creates distinct; next year restarts at 0001', async () => {
    const numbers: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await call(
        'E1',
        `POST /invoices #${i + 1}`,
        201,
        invoice(await confirmedPaid()),
      );
      numbers.push(body<{ invoiceNumber: string }>(r).invoiceNumber);
    }
    expect(numbers).toEqual([1, 2, 3].map((n) => `INV-${istYear}-000${n}`));
    note('E1', '3 invoices', `INV-${istYear}-0001..0003`, numbers.join(', '));

    const [a, b] = await Promise.all([
      invoice(await confirmedPaid()),
      invoice(await confirmedPaid()),
    ]);
    const pair = [a, b]
      .map((r) => body<{ invoiceNumber: string }>(r).invoiceNumber)
      .sort();
    log.push(
      `| E1 | 2 × parallel POST /invoices | 201 + 201, distinct | ${a.status} + ${b.status} | ${pair.join(', ')} |`,
    );
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(pair).toEqual([`INV-${istYear}-0004`, `INV-${istYear}-0005`]);

    const service = app.get(InvoiceService);
    const realNow = service.now;
    service.now = () => new Date(`${istYear + 1}-01-02T10:00:00+05:30`);
    try {
      const next = await call(
        'E1',
        'POST /invoices with the clock in the next year',
        201,
        invoice(await confirmedPaid()),
      );
      expect(body<{ invoiceNumber: string }>(next).invoiceNumber).toBe(
        `INV-${istYear + 1}-0001`,
      );
      note(
        'E1',
        'next-year invoice',
        `INV-${istYear + 1}-0001`,
        body<{ invoiceNumber: string }>(next).invoiceNumber,
      );
    } finally {
      service.now = realNow;
    }
  });

  it('E2 allowed on CONFIRMED/DISPATCHED/DELIVERED; refused on PENDING/CANCELLED; TASK-27: no payment needed', async () => {
    const dispatched = await confirmedPaid();
    const d1 = await packReady(dispatched);
    await dispatchTo(d1.dispatchId, 'DISPATCHED');
    expect(
      (await call('E2', 'invoice on DISPATCHED', 201, invoice(dispatched)))
        .status,
    ).toBe(201);

    const delivered = await confirmedPaid();
    const d2 = await packReady(delivered);
    await dispatchTo(d2.dispatchId, 'DISPATCHED');
    await dispatchTo(d2.dispatchId, 'DELIVERED');
    expect(
      (await call('E2', 'invoice on DELIVERED', 201, invoice(delivered)))
        .status,
    ).toBe(201);

    const pending = await newOrder();
    await pay(pending, 1000);
    expect(
      (await call('E2', 'invoice on PENDING', 400, invoice(pending))).status,
    ).toBe(400);
    const cancelled = await newOrder();
    await pay(cancelled, 1000);
    await status(cancelled, 'CANCELLED');
    expect(
      (await call('E2', 'invoice on CANCELLED', 400, invoice(cancelled)))
        .status,
    ).toBe(400);
    const unpaid = await confirmedPaid(0);
    expect(
      (await call('E2', 'invoice with no payment', 201, invoice(unpaid)))
        .status,
    ).toBe(201);
  });

  it('E3 PDF payment section from the dues rule; business lines only when set', async () => {
    const id = await confirmedPaid(400);
    const inv = body<{ id: string }>(await invoice(id));
    const capture = async () => {
      // Capture exactly what pdfkit is asked to print, while still rendering it.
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
        .get(`/invoices/${inv.id}/pdf`)
        .set(as(staff))
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      wrap.mockRestore();
      expect(r.status).toBe(200);
      expect((r.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
      return lines;
    };

    const plain = await capture();
    for (const line of [
      'Total Rs. 1,000.00',
      'Paid Rs. 400.00',
      'Balance due Rs. 600.00',
      'Payment due',
      'Paid by Cash',
    ]) {
      expect(plain).toContain(line);
    }
    expect(plain.some((l) => l.includes('₹'))).toBe(false);
    expect(plain.some((l) => /GSTIN|^Phone: TEST|^Email: test/.test(l))).toBe(
      false,
    );
    note(
      'E3',
      'PDF payment lines (no env)',
      'Total Rs. 1,000.00 / Paid Rs. 400.00 / Balance due Rs. 600.00 / Payment due; no business lines',
      `${plain.filter((l) => /^(Total|Paid|Balance|Payment) /.test(l)).join(' / ')}; business lines: none`,
    );

    Object.assign(process.env, {
      BUSINESS_ADDRESS: 'Test address line',
      BUSINESS_PHONE: 'TEST-PHONE',
      BUSINESS_EMAIL: 'test@example.com',
      BUSINESS_GSTIN: 'TEST-GSTIN',
    });
    const withEnv = await capture();
    for (const k of BUSINESS) delete process.env[k];
    for (const line of [
      'Test address line',
      'Phone: TEST-PHONE',
      'Email: test@example.com',
      'GSTIN: TEST-GSTIN',
    ]) {
      expect(withEnv).toContain(line);
    }
    note(
      'E3',
      'PDF business lines with env set',
      '4 lines',
      withEnv
        .filter((l) =>
          /Test address|TEST-PHONE|test@example|TEST-GSTIN/.test(l),
        )
        .join(' / '),
    );
  });

  it('E4 invoices CSV rows/totals match the API', async () => {
    const q = { from: '2000-01-01', to: `${istYear}-12-31` };
    const list = body<
      {
        invoiceNumber: string;
        order: { items: { quantity: string; unitPrice: string }[] };
      }[]
    >(await api().get('/invoices').query(q).set(as(staff)));
    const csv = await call(
      'E4',
      'GET /reports/export/invoices/csv?from&to',
      200,
      api().get('/reports/export/invoices/csv').query(q).set(as(owner)),
    );
    const lines = csv.text.trim().split('\n');
    const head = lines[0].split(',');
    const sum = (col: string) =>
      Math.round(
        lines
          .slice(1)
          .reduce((s, l) => s + Number(l.split(',')[head.indexOf(col)]), 0) *
          100,
      ) / 100;
    const apiTotal = list.reduce(
      (s, i) =>
        s +
        i.order.items.reduce(
          (t, it) => t + Number(it.quantity) * Number(it.unitPrice),
          0,
        ),
      0,
    );
    expect(head).toEqual([
      'Invoice No',
      'Date',
      'Order',
      'Customer',
      'Total',
      'Collected',
      'Due',
      'Status',
      'Shipping Charge',
    ]);
    expect([lines.length - 1, sum('Total')]).toEqual([list.length, apiTotal]);
    expect(
      lines.slice(1).some((l) => l.startsWith(`INV-${istYear + 1}-`)),
    ).toBe(false); // outside the range
    note(
      'E4',
      'CSV vs API (this year)',
      `${list.length} rows / Rs. ${apiTotal}`,
      `${lines.length - 1} rows / Rs. ${sum('Total')}; due Rs. ${sum('Due')}`,
    );
  });

  it('E5 dispatch notes saved; dispatch CSV by status matches the API', async () => {
    const id = await confirmedPaid();
    const { dispatchId } = await packReady(id);
    const r = await call(
      'E5',
      'PATCH dispatch READY→DISPATCHED with notes',
      200,
      dispatchTo(dispatchId, 'DISPATCHED', 'Handed to courier (test)'),
    );
    expect(body<{ notes: string }>(r).notes).toBe('Handed to courier (test)');
    const r2 = await call(
      'E5',
      'PATCH same status, notes only',
      200,
      dispatchTo(dispatchId, 'DISPATCHED', 'Tracking TEST-123'),
    );
    expect(body<{ notes: string }>(r2).notes).toBe('Tracking TEST-123');
    const all = body<{ status: string }[]>(
      await api().get('/dispatches').set(as(staff)),
    );
    for (const s of ['DISPATCHED', 'READY', 'DELIVERED']) {
      const csv = await call(
        'E5',
        `GET /reports/export/dispatch/csv?status=${s}`,
        200,
        api()
          .get('/reports/export/dispatch/csv')
          .query({ status: s })
          .set(as(owner)),
      );
      const rows = csv.text.trim().split('\n').slice(1).filter(Boolean);
      expect(rows.length).toBe(all.filter((d) => d.status === s).length);
      note(
        'E5',
        `dispatch CSV status=${s} vs GET /dispatches`,
        String(all.filter((d) => d.status === s).length),
        String(rows.length),
      );
    }
    const csv = (
      await api()
        .get('/reports/export/dispatch/csv')
        .query({ status: 'DISPATCHED' })
        .set(as(owner))
    ).text;
    expect(csv).toContain('Tracking TEST-123');
  });

  it('E6 packing audit with actor; order detail shows Packed by', async () => {
    const id = await confirmedPaid();
    const { packagingId } = await packReady(id);
    const audit = body<{
      items: { action: string; actor: { fullName: string } }[];
    }>(
      await call(
        'E6',
        'GET /audit-logs?entityType=Packaging',
        200,
        api()
          .get('/audit-logs')
          .query({ entityType: 'Packaging', entityId: packagingId })
          .set(as(owner)),
      ),
    ).items;
    expect(audit.map((a) => `${a.action} by ${a.actor.fullName}`)).toEqual([
      'packaging.packed by Task 09 Staff',
    ]);
    const order = body<{ packedBy: { name: string; at: string } | null }>(
      await api().get(`/orders/${id}`).set(as(staff)),
    );
    expect(order.packedBy?.name).toBe('Task 09 Staff');
    note(
      'E6',
      'packing audit / order packedBy',
      'packaging.packed by Task 09 Staff / Task 09 Staff',
      `${audit[0].action} by ${audit[0].actor.fullName} / ${order.packedBy?.name}`,
    );
  });

  it('E7 WEBSITE unpaid 409; DIRECT unpaid ok; stock out only at packing (TASK-13)', async () => {
    const w = await confirmedPaid(400, 'WEBSITE');
    const dw = await packReady(w);
    expect(
      (
        await call(
          'E7',
          'dispatch WEBSITE PARTIAL',
          409,
          dispatchTo(dw.dispatchId, 'DISPATCHED'),
        )
      ).status,
    ).toBe(409);
    const d = await confirmedPaid(0, 'DIRECT');
    const dd = await packReady(d);
    expect(
      (
        await call(
          'E7',
          'dispatch DIRECT unpaid',
          200,
          dispatchTo(dd.dispatchId, 'DISPATCHED'),
        )
      ).status,
    ).toBe(200);
    // TASK-13 WP-A: packing takes stock out (one OUT per packed line, linked to
    // its sale); invoices and dispatch still move no stock.
    const after = await prisma.stockMovement.count();
    const packed = await prisma.sale.count({
      where: { orderId: { not: null }, stockMovementId: { not: null } },
    });
    expect(movementsAfterSetup).toBe(1);
    expect(after).toBe(movementsAfterSetup + packed);
    note(
      'E7',
      'stock movements after setup + packed lines vs after all actions (invoice/dispatch add none)',
      `${movementsAfterSetup} + ${packed}`,
      `${after}`,
    );
  });
});
