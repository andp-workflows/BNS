import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { readFileSync } from 'fs';
import { join } from 'path';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { App } from 'supertest/types';

import { AppModule } from '../app.module';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { ResponseInterceptor } from '../common/interceptors/response.interceptor';
import { parseCsv } from '../inventory/opening-stock';
import { XLSX_TYPE } from './sheet';

/**
 * TASK-21 WP-D: Excel imports and exports. Each import: template download → fill → upload
 * → dry run → confirm → the same file again imports nothing new. Run in the go-live order
 * (products, opening stock, customers, pre-orders) on an empty database, so it is also the
 * data-load rehearsal with the templates. Every CSV export: the .xlsx twin has the same rows
 * and the same totals. Gated by TASK21D_E2E=1 on a disposable DATABASE_URL. Synthetic data.
 */
const describeDatabase =
  process.env.TASK21D_E2E === '1' ? describe : describe.skip;

jest.setTimeout(300_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const binary = (res: Res, cb: (e: Error | null, b: Buffer) => void) => {
  const parts: Buffer[] = [];
  res.on('data', (c: Buffer) => parts.push(c));
  res.on('end', () => cb(null, Buffer.concat(parts)));
};
interface Result {
  dryRun: boolean;
  fatal: string | null;
  notes: string[];
  summary: {
    rows: number;
    new: number;
    updated: number;
    unchanged: number;
    errors: number;
    imported: number;
  };
  lines: { row: number; status: string; messages: string[] }[];
  errors: { row: number; column: string; message: string }[];
}

describeDatabase('TASK-21 WP-D Excel imports and exports (e2e)', () => {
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
  async function template(kind: string, token = owner) {
    const r = await api()
      .get(`/imports/${kind}/template`)
      .set(as(token))
      .buffer(true)
      .parse(binary);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain(XLSX_TYPE);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.body as ArrayBuffer);
    return wb;
  }
  /** Fill rows from row 3 (row 2 is the grey example), the way a person types them. */
  async function fill(wb: ExcelJS.Workbook, rows: unknown[][]) {
    const ws = wb.worksheets[0];
    rows.forEach(
      (r, i) => (ws.getRow(3 + i).values = r as ExcelJS.CellValue[]),
    );
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
  async function upload(
    kind: string,
    file: Buffer,
    confirm: boolean,
    extra: Record<string, string> = {},
    token = owner,
  ) {
    let req = api()
      .post(`/imports/${kind}`)
      .set(as(token))
      .field('confirm', String(confirm));
    for (const [k, v] of Object.entries(extra)) req = req.field(k, v);
    const r = await req.attach('file', file, `${kind}.xlsx`);
    expect(r.status).toBe(201);
    return body<Result>(r);
  }

  beforeAll(async () => {
    const o = await prisma.user.create({
      data: {
        fullName: 'Task 21D Owner',
        email: 'task21d-owner@example.com',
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
    owner = await login('task21d-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 21D Staff',
      email: 'task21d-staff@example.com',
      password,
    });
    staff = await login('task21d-staff@example.com');
  });

  afterAll(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('D1 products: template → 3 new + 1 problem → confirm → change one price → re-run adds nothing new', async () => {
    expect(
      (await api().get('/imports/products/template').set(as(staff))).status,
    ).toBe(403);
    const wb = await template('products');
    const ws = wb.getWorksheet('Products')!;
    expect(ws.getCell('A1').value).toBe('SKU *');
    expect(ws.getRow(2).font?.italic).toBe(true);
    expect(wb.getWorksheet('How to fill')).toBeDefined();
    const rows = [
      [
        'TEST-T21D-OIL',
        'Test Oil 21D',
        '100 ml',
        250,
        'Hair Care',
        '',
        100,
        'ML',
        'APPROVED',
        'Yes',
        'Yes',
      ],
      [
        'TEST-T21D-SOAP',
        'Test Soap 21D',
        '75 g',
        '120',
        'Soaps',
        '',
        75,
        'G',
        '',
        '',
        '',
      ],
      [
        'TEST-T21D-BALM',
        'Test Balm 21D',
        '10 g',
        90.5,
        'Face & Body',
        '',
        '',
        '',
        'PROVISIONAL',
        'Yes',
        'No',
      ],
      [
        'TEST-T21D-BAD',
        'Test Bad 21D',
        '10 g',
        50,
        '',
        '',
        '',
        '',
        'PROVISIONAL',
        'Yes',
        'Yes',
      ],
    ];
    const file = await fill(wb, rows);
    const dry = await upload('products', file, false);
    expect(dry.dryRun).toBe(true);
    expect(dry.summary).toMatchObject({
      rows: 4,
      new: 3,
      updated: 0,
      errors: 1,
      imported: 0,
    });
    expect(dry.lines.find((l) => l.row === 6)!.messages).toEqual([
      'A product can be on the website only when it is active and APPROVED',
    ]);
    expect(
      await prisma.product.count({
        where: { sku: { startsWith: 'TEST-T21D' } },
      }),
    ).toBe(0);
    const done = await upload('products', file, true);
    expect(done.summary).toMatchObject({ new: 3, errors: 1, imported: 3 });
    const oil = await prisma.product.findUniqueOrThrow({
      where: { sku: 'TEST-T21D-OIL' },
    });
    expect([
      Number(oil.sellingPrice),
      oil.isWebsiteAvailable,
      oil.approvalStatus,
    ]).toEqual([250, true, 'APPROVED']);
    id.oil = oil.id;
    const again = await upload('products', file, false);
    expect(again.summary).toMatchObject({
      new: 0,
      updated: 0,
      unchanged: 3,
      errors: 1,
    });
    rows[1][3] = 130;
    const price = await upload(
      'products',
      await fill(await template('products'), rows),
      true,
    );
    expect(price.summary).toMatchObject({
      new: 0,
      updated: 1,
      unchanged: 2,
      imported: 1,
    });
    expect(price.lines.find((l) => l.row === 4)!.messages).toEqual([
      'Changes: sellingPrice',
    ]);
    const audit = await prisma.auditLog.count({
      where: { action: { startsWith: 'product.' }, actorId: id.owner },
    });
    expect(audit).toBeGreaterThanOrEqual(4);
  });

  it('D2 opening stock: template → upload with problems by row and column → confirm → re-run imports nothing', async () => {
    const wb = await template('opening-stock');
    const file = await fill(wb, [
      [
        'TEST-T21D-OIL',
        'T21D-OIL-1',
        new Date(Date.UTC(2027, 5, 30)),
        20,
        'shelf A',
      ],
      ['TEST-T21D-SOAP', 'T21D-SOAP-1', '31/12/2027', '1,200', ''],
      ['TEST-T21D-SOAP', 'T21D-SOAP-2', '2027-02-30', 0, ''],
      ['NOPE-SKU', 'T21D-X-1', '2027-01-01', 3, ''],
    ]);
    const dry = await upload('opening-stock', file, false);
    expect(dry.summary).toMatchObject({ rows: 4, new: 2, errors: 2 });
    expect(
      dry.errors.map((e) => `Row ${e.row}, ${e.column}: ${e.message}`),
    ).toEqual([
      'Row 5, Expiry date: must be a real date, like 2027-03-31',
      'Row 5, Quantity: must be a whole number above 0',
    ]);
    expect(dry.lines.find((l) => l.row === 6)!.messages).toEqual([
      'Unknown SKU "NOPE-SKU"',
    ]);
    const x = await api()
      .post('/imports/errors')
      .set(as(owner))
      .send({ errors: dry.errors })
      .buffer(true)
      .parse(binary);
    const ewb = new ExcelJS.Workbook();
    await ewb.xlsx.load(x.body as ArrayBuffer);
    expect(ewb.getWorksheet('Problems')!.rowCount).toBe(3);
    const done = await upload('opening-stock', file, true);
    expect(done.summary.imported).toBe(2);
    const soap = await prisma.batch.findFirstOrThrow({
      where: { batchNumber: 'T21D-SOAP-1' },
    });
    expect([
      Number(soap.currentQuantity),
      soap.expiryDate.toISOString().slice(0, 10),
    ]).toEqual([1200, '2027-12-31']);
    const again = await upload('opening-stock', file, false);
    expect(again.summary).toMatchObject({ new: 0, unchanged: 2, errors: 2 });
    expect((await upload('opening-stock', file, true)).summary.imported).toBe(
      0,
    );
    expect(
      await prisma.batch.count({
        where: { batchNumber: { startsWith: 'T21D-' } },
      }),
    ).toBe(2);
    // The CSV route of TASK-13 still works.
    const csv = await api()
      .post('/inventory/opening-stock/import')
      .set(as(owner))
      .send({
        fileName: 'x.csv',
        csv: 'sku,batch_number,expiry_date,quantity,note\nTEST-T21D-OIL,T21D-OIL-1,2027-06-30,20,\n',
        confirm: false,
      });
    expect(body<{ summary: { errors: number } }>(csv).summary.errors).toBe(1);
  });

  it('D3 customers (Staff may import): phone matching, update, no-phone, bad phone; re-run adds nothing', async () => {
    await api()
      .post('/customers')
      .set(as(owner))
      .send({ customerName: 'Synthetic Known', phone: '9000002301' });
    const wb = await template('customers', staff);
    const file = await fill(wb, [
      ['Synthetic Known', '+91 90000 02301', '', '5 New Lane, Pune', ''],
      ['Synthetic Newa', '9000002302', 'newa@example.com', '', ''],
      ['Synthetic Nophone', '', '', '', 'walk-in regular'],
      ['Synthetic Badphone', '12345', '', '', ''],
    ]);
    const dry = await upload('customers', file, false, {}, staff);
    expect(dry.summary).toMatchObject({ new: 2, updated: 1, errors: 1 });
    const done = await upload('customers', file, true, {}, staff);
    expect(done.summary.imported).toBe(3);
    const known = await prisma.customer.findMany({
      where: { phoneNormalized: '9000002301' },
    });
    expect(known.map((c) => c.address)).toEqual(['5 New Lane, Pune']);
    const again = await upload('customers', file, false, {}, staff);
    expect(again.summary).toMatchObject({
      new: 0,
      updated: 0,
      unchanged: 3,
      errors: 1,
    });
    expect(
      await prisma.customer.count({
        where: { customerName: { startsWith: 'Synthetic' } },
      }),
    ).toBe(3);
  });

  it('D4 pre-orders for a DRAFT market day: grouped by customer; a locked day is refused; re-run adds nothing', async () => {
    const d = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: '2031-11-02', venue: 'Synthetic Venue 21D' });
    id.day = body<{ id: string }>(d).id;
    const wb = await template('pre-orders', staff);
    const rows = [
      ['Synthetic Newa', '9000002302', 'TEST-T21D-OIL', 2],
      ['Synthetic Newa', '9000002302', 'TEST-T21D-SOAP', 1],
      ['Synthetic Pre Two', '', 'TEST-T21D-SOAP', 3],
      ['Synthetic Pre Two', '', 'NOPE-SKU', 1],
    ];
    const file = await fill(wb, rows);
    const none = await upload('pre-orders', file, false, {}, staff);
    expect(none.fatal).toBe('Choose the market day first.');
    const dry = await upload(
      'pre-orders',
      file,
      false,
      { marketDayId: id.day },
      staff,
    );
    expect(dry.summary).toMatchObject({ new: 3, errors: 1 });
    const done = await upload(
      'pre-orders',
      file,
      true,
      { marketDayId: id.day },
      staff,
    );
    expect(done.summary.imported).toBe(3);
    const orders = await prisma.farmerMarketOrder.findMany({
      where: { marketDayId: id.day },
      include: { items: true },
      orderBy: { customerName: 'asc' },
    });
    expect(
      orders.map((o) => [
        o.customerName,
        o.orderType,
        o.items.length,
        !!o.customerId,
      ]),
    ).toEqual([
      ['Synthetic Newa', 'PRE_ORDER', 2, true],
      ['Synthetic Pre Two', 'PRE_ORDER', 1, false],
    ]);
    const again = await upload(
      'pre-orders',
      file,
      true,
      { marketDayId: id.day },
      staff,
    );
    expect(again.summary).toMatchObject({ new: 0, unchanged: 3, imported: 0 });
    await api()
      .patch(`/farmer-market/market-days/${id.day}/status`)
      .set(as(owner))
      .send({ status: 'LOCKED' });
    const locked = await upload(
      'pre-orders',
      file,
      false,
      { marketDayId: id.day },
      staff,
    );
    expect(locked.fatal).toBe(
      'This market has started, so it takes no new pre-orders. Sell as a walk-in, or tap “Back to planning” on the market day.',
    );
  });

  it('A-TPL docs/templates/product-master.xlsx loads through the Products import; what has no place yet is said', async () => {
    const file = readFileSync(
      join(__dirname, '../../../../docs/templates/product-master.xlsx'),
    );
    const dry = await upload('products', file, false);
    expect([dry.fatal, dry.errors, dry.summary]).toMatchObject([
      null,
      [],
      { rows: 2, new: 2, errors: 0 },
    ]);
    expect(dry.notes).toEqual([
      'Not imported: Price at Aundh, Price at Baner. OPS has one price per product for now. Prices per market come after the price types are decided; keep them in your file.',
      'Not imported: Batch naming format, Ingredients / raw materials, Special features, Shelf life (months). OPS has no place for these yet; keep them in your file.',
    ]);
    expect((await upload('products', file, true)).summary.imported).toBe(2);
    const p = await prisma.product.findUniqueOrThrow({
      where: { sku: 'SAMPLE-AN-80' },
    });
    expect([
      p.productName,
      p.variantOrSize,
      Number(p.sellingPrice),
      Number(p.packWeightValue),
      p.packWeightUnit,
      p.isWebsiteAvailable,
    ]).toEqual(['Sample Anantmool Soap', '80 g', 150, 80, 'G', false]);
    expect((await upload('products', file, true)).summary).toMatchObject({
      unchanged: 2,
      imported: 0,
    });
  });

  it('A-XLS a pre-order file asking for more than is left is flagged at the check and saves no half order', async () => {
    const d = await api()
      .post('/farmer-market/market-days')
      .set(as(owner))
      .send({ marketDate: '2031-11-09', venue: 'Synthetic Venue 21D-2' });
    const day = { marketDayId: body<{ id: string }>(d).id };
    const file = await fill(await template('pre-orders', staff), [
      ['Synthetic Greedy', '9000002309', 'TEST-T21D-SOAP', 1],
      ['Synthetic Greedy', '9000002309', 'TEST-T21D-OIL', 99999],
      ['Synthetic Modest', '9000002310', 'TEST-T21D-SOAP', 1],
    ]);
    const dry = await upload('pre-orders', file, false, day, staff);
    expect(dry.summary).toMatchObject({ new: 1, errors: 2 });
    expect(dry.lines[0].messages[0]).toMatch(
      /^Only \d+ of TEST-T21D-OIL left\. Lower the quantity, or pack more first\.$/,
    );
    await upload('pre-orders', file, true, day, staff);
    expect(
      (
        await prisma.farmerMarketOrder.findMany({
          where: { marketDayId: day.marketDayId },
        })
      ).map((o) => o.customerName),
    ).toEqual(['Synthetic Modest']);
  });

  it('D5 the upload limits: a file above the size limit and a non-spreadsheet are refused in plain words', async () => {
    const big = await api()
      .post('/imports/customers')
      .set(as(owner))
      .field('confirm', 'false')
      .attach('file', Buffer.alloc(5 * 1024 * 1024 + 10, 'a'), 'big.csv');
    expect(body<Result>(big).fatal).toBe(
      'The file is larger than 5 MB. Split it into smaller files.',
    );
    const pdf = await api()
      .post('/imports/customers')
      .set(as(owner))
      .field('confirm', 'false')
      .attach('file', Buffer.from([0x25, 0x50, 0x44, 0x46, 0, 1]), 'x.pdf');
    expect(body<Result>(pdf).fatal).toBe('Upload an .xlsx or .csv file.');
  });

  it('D6 every CSV export has an .xlsx twin with the same rows and totals', async () => {
    // A sale so the money exports have numbers in them.
    await api()
      .patch(`/farmer-market/market-days/${id.day}/status`)
      .set(as(owner))
      .send({ status: 'DRAFT' });
    const lot = await prisma.batch.findFirstOrThrow({
      where: { batchNumber: 'T21D-OIL-1' },
    });
    await api().post('/farmer-market/market-stocks').set(as(owner)).send({
      marketDayId: id.day,
      productId: id.oil,
      batchId: lot.id,
      quantitySent: 5,
    });
    await api()
      .patch(`/farmer-market/market-days/${id.day}/status`)
      .set(as(owner))
      .send({ status: 'LOCKED' });
    await api()
      .post(`/farmer-market/market-days/${id.day}/walk-in`)
      .set(as(staff))
      .send({
        customerPhone: '9000002302',
        lines: [{ productId: id.oil, batchId: lot.id, quantity: 2 }],
        payment: { status: 'PENDING' },
      });
    const today = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
    const paths = [
      '/payments/dues/export/csv',
      `/reports/export/daily-summary/csv?date=2031-11-02`,
      `/reports/export/daily-summary/csv?date=${today}`,
      '/reports/export/stock-attention/csv',
      '/reports/export/sales-by-product/csv',
      '/reports/export/customer-history/csv',
      '/reports/export/orders-all-sources/csv',
      '/reports/export/incentive-summary/csv',
      '/reports/export/special-stock-movements/csv',
      '/reports/export/employee-activity/csv',
      `/reports/export/market-day/${id.day}/product-totals/csv`,
      `/reports/export/market-day/${id.day}/csv`,
      '/reports/export/products/csv',
      `/reports/export/day-close/${id.day}/csv`,
      '/reports/export/stock/csv',
      '/reports/export/inventory-movements/csv',
      '/reports/export/invoices/csv',
      '/reports/export/dispatch/csv',
      '/reports/export/orders/csv',
      '/reports/export/payments/csv',
      '/reports/export/sales/csv',
      '/sales/payment-report/export',
    ];
    const checked: string[] = [];
    for (const path of paths) {
      const c = await api().get(path).set(as(owner));
      expect([path, c.status]).toEqual([path, 200]);
      const table = parseCsv(c.text);
      const x = await api()
        .get(path)
        .set(as(owner))
        .set('Accept', XLSX_TYPE)
        .buffer(true)
        .parse(binary);
      expect([path, x.status, x.headers['content-type']]).toEqual([
        path,
        200,
        XLSX_TYPE,
      ]);
      expect(x.headers['content-disposition']).toMatch(/\.xlsx"$/);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(x.body as ArrayBuffer);
      const ws = wb.worksheets[0];
      expect([path, ws.actualRowCount]).toEqual([path, table.length]);
      expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
      // Totals: every numeric column adds up to the same figure in both files.
      const header = table[0];
      header.forEach((h, c) => {
        let csvSum = 0;
        let xSum = 0;
        for (let r = 1; r < table.length; r++) {
          const v = table[r][c] ?? '';
          if (/^-?\d+(\.\d+)?$/.test(v)) csvSum += Number(v);
          const cell = ws.getCell(r + 1, c + 1).value;
          if (typeof cell === 'number') xSum += cell;
          else if (typeof cell === 'string' && /^-?\d+(\.\d+)?$/.test(cell))
            xSum += Number(cell);
        }
        expect([path, h, Math.round(xSum * 100)]).toEqual([
          path,
          h,
          Math.round(csvSum * 100),
        ]);
      });
      checked.push(`${path} ${table.length - 1}`);
    }
    expect(checked).toHaveLength(paths.length);
  });
});
