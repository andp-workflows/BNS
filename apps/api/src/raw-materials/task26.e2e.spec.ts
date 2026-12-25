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
import { XLSX_TYPE } from '../excel/sheet';
import { todayIst } from './materials.service';

/**
 * TASK-26: raw materials that arrive (receive, on hand, units, corrections, permissions, Excel).
 * Gated by TASK26_E2E=1 on a disposable DATABASE_URL. Synthetic data.
 */
const describeDatabase =
  process.env.TASK26_E2E === '1' ? describe : describe.skip;

jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) =>
  JSON.stringify((r.body as { message?: unknown }).message ?? '');
const binary = (res: Res, cb: (e: Error | null, b: Buffer) => void) => {
  const parts: Buffer[] = [];
  res.on('data', (c: Buffer) => parts.push(c));
  res.on('end', () => cb(null, Buffer.concat(parts)));
};
interface Material {
  id: string;
  name: string;
  unit: string;
  received: number;
  used: number;
  onHand: number;
  notCounted: number;
  lastReceivedOn: string | null;
}
interface Receipt {
  receivedOn: string;
  material: string;
  quantity: number;
  unit: string;
  supplier: string | null;
  recordedBy: string;
}
interface ImportResult {
  summary: {
    new: number;
    unchanged: number;
    errors: number;
    imported: number;
  };
  lines: { row: number; status: string; messages: string[] }[];
}

describeDatabase('TASK-26 raw materials received (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let bulkBatchId: string;

  const api = () => request(app.getHttpServer());
  const as = (t: string) => ({ Authorization: `Bearer ${t}` });
  async function login(email: string) {
    const r = await api().post('/auth/login').send({ email, password });
    expect(r.status).toBe(200);
    return body<{ accessToken: string }>(r).accessToken;
  }
  const receive = (payload: object, t = staff) =>
    api().post('/raw-materials/receipts').set(as(t)).send(payload);
  const use = (payload: object, t = staff) =>
    api()
      .post('/raw-material-references')
      .set(as(t))
      .send({ bulkBatchId, ...payload });
  const list = async (search = '') =>
    body<Material[]>(
      await api().get('/raw-materials').query({ search }).set(as(staff)),
    );
  const one = async (name: string) =>
    (await list()).find((m) => m.name === name)!;
  const receipts = async (q: Record<string, string> = {}) =>
    body<Receipt[]>(
      await api().get('/raw-materials/receipts').query(q).set(as(staff)),
    );

  beforeAll(async () => {
    await prisma.user.create({
      data: {
        fullName: 'Task 26 Owner',
        email: 'task26-owner@example.com',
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
    owner = await login('task26-owner@example.com');
    await api().post('/users').set(as(owner)).send({
      fullName: 'Task 26 Staff',
      email: 'task26-staff@example.com',
      password,
    });
    staff = await login('task26-staff@example.com');
    const b = await api().post('/bulk-batches').set(as(owner)).send({
      code: 'T26-BULK',
      formulationName: 'Test Hair Oil',
      unit: 'G',
      manufacturedQuantity: 5000,
      manufacturedAt: '2026-12-01',
      expiryDate: '2032-12-31',
    });
    expect(b.status).toBe(201);
    bulkBatchId = body<{ id: string }>(b).id;
  });

  afterAll(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
  });

  it('R1 permissions: signed out 401 everywhere; Staff and Owner can both add and receive', async () => {
    for (const path of [
      '/raw-materials',
      '/raw-materials/receipts',
      '/raw-materials/receipts/export',
    ])
      expect((await api().get(path)).status).toBe(401);
    expect((await api().post('/raw-materials').send({})).status).toBe(401);
    expect((await api().post('/raw-materials/receipts').send({})).status).toBe(
      401,
    );
    for (const [t, name] of [
      [owner, 'Beeswax'],
      [staff, 'Coconut  oil'],
    ])
      expect(
        (
          await api()
            .post('/raw-materials')
            .set(as(t))
            .send({ name, unit: 'KG' })
        ).status,
      ).toBe(201);
    const again = await api()
      .post('/raw-materials')
      .set(as(staff))
      .send({ name: ' coconut OIL', unit: 'L' });
    expect(again.status).toBe(409);
    expect(message(again)).toContain('already on the list');
    expect((await list()).map((m) => [m.name, m.onHand])).toEqual([
      ['Beeswax', 0],
      ['Coconut oil', 0],
    ]);
  });

  it('R2 receive: units add up, today is the default date, a new material is added inline, Activity is written', async () => {
    const m = await one('Coconut oil');
    expect(
      (
        await receive({
          materialId: m.id,
          quantity: 25,
          unit: 'KG',
          receivedOn: '2026-12-10',
          supplier: 'Synthetic Oils',
        })
      ).status,
    ).toBe(201);
    const second = await receive({
      materialId: m.id,
      quantity: 500.5,
      unit: 'G',
    });
    expect(body<{ material: Material }>(second).material.onHand).toBe(25.5005);
    expect(await one('Coconut oil')).toMatchObject({
      received: 25.5005,
      used: 0,
      lastReceivedOn: todayIst(),
    });
    const inline = await receive({
      materialName: 'Rose water',
      quantity: 750,
      unit: 'ML',
    });
    expect(inline.status).toBe(201);
    expect(await one('Rose water')).toMatchObject({ unit: 'ML', onHand: 750 });
    // The same name in another case is the same material.
    await receive({ materialName: 'ROSE WATER', quantity: 1, unit: 'L' });
    expect((await one('Rose water')).onHand).toBe(1750);
    expect((await list('rose')).length).toBe(1);

    const audit = await prisma.auditLog.findMany({
      where: { action: 'raw-material.receive' },
    });
    expect(audit).toHaveLength(4);
  });

  it('R3 refusals: wrong kind of unit, zero, future or unreal date, minus without a note, unknown material', async () => {
    const { id: materialId } = await one('Coconut oil');
    const before = (await receipts()).length;
    const cases: [object, number, RegExp][] = [
      [{ materialId, quantity: 1, unit: 'L' }, 400, /cannot be converted/],
      [{ materialId, quantity: 0, unit: 'KG' }, 400, /quantity/],
      [{ materialId, quantity: 1.234, unit: 'KG' }, 400, /quantity/],
      [
        { materialId, quantity: 1, unit: 'KG', receivedOn: '2099-01-01' },
        400,
        /future/,
      ],
      [
        { materialId, quantity: 1, unit: 'KG', receivedOn: '2026-02-31' },
        400,
        /not a real date/,
      ],
      [{ materialId, quantity: -1, unit: 'KG' }, 400, /add a note/],
      [{ quantity: 1, unit: 'KG' }, 400, /Choose a material/],
      [
        {
          materialId: '00000000-0000-4000-8000-000000000000',
          quantity: 1,
          unit: 'KG',
        },
        404,
        /not found/,
      ],
      [{ materialId, quantity: 1, unit: 'KG', price: 10 }, 400, /price/],
    ];
    for (const [payload, status, text] of cases) {
      const r = await receive(payload);
      expect([payload, r.status]).toEqual([payload, status]);
      expect(message(r)).toMatch(text);
    }
    expect((await receipts()).length).toBe(before);
  });

  it('R4 on hand goes down when a batch records what it used; typed units convert; product stock never moves', async () => {
    const stock = await prisma.stockMovement.count();
    expect(
      body<{ warning: string | null }>(
        await use({ materialName: 'coconut oil', quantity: 2.5, unit: 'Kg' }),
      ).warning,
    ).toBeNull();
    await use({ materialName: 'Coconut Oil', quantity: 500, unit: 'grams' });
    expect(await one('Coconut oil')).toMatchObject({
      used: 3,
      onHand: 22.5005,
      notCounted: 0,
    });
    expect(await prisma.stockMovement.count()).toBe(stock);
  });

  it('R5 using more than is on hand, or a unit that cannot be counted, warns but saves', async () => {
    const more = await use({
      materialName: 'Beeswax',
      quantity: 400,
      unit: 'g',
    });
    expect(more.status).toBe(201);
    expect(body<{ warning: string }>(more).warning).toMatch(
      /more Beeswax than is on hand: now -0.4 kg/,
    );
    const odd = await use({
      materialName: 'Beeswax',
      quantity: 2,
      unit: 'blocks',
    });
    expect(odd.status).toBe(201);
    expect(body<{ warning: string }>(odd).warning).toMatch(/does not change/);
    expect(await one('Beeswax')).toMatchObject({ onHand: -0.4, notCounted: 1 });
    // A material that is not on the list: a plain record, as before.
    expect(
      body<{ warning: string | null }>(
        await use({ materialName: 'Lavender', quantity: 1, unit: 'kg' }),
      ).warning,
    ).toBeNull();
  });

  it('R6 corrections: a minus entry with a note, on the arrival and on the batch', async () => {
    const { id: materialId, onHand } = await one('Coconut oil');
    expect(
      (
        await receive({
          materialId,
          quantity: -5,
          unit: 'KG',
          note: 'typed 25, 20 arrived',
        })
      ).status,
    ).toBe(201);
    expect((await one('Coconut oil')).onHand).toBeCloseTo(onHand - 5, 5);
    const bad = await use({
      materialName: 'Coconut oil',
      quantity: -1,
      unit: 'kg',
    });
    expect(bad.status).toBe(400);
    await use({
      materialName: 'Coconut oil',
      quantity: -1,
      unit: 'kg',
      note: 'recorded 1 kg too much',
    });
    expect((await one('Coconut oil')).onHand).toBeCloseTo(onHand - 4, 5);
  });

  it('R7 receipts: filter by material and date (inclusive); the Excel download has the same rows', async () => {
    const { id: materialId } = await one('Coconut oil');
    expect(
      (
        await receipts({ materialId, from: '2026-12-10', to: '2026-12-10' })
      ).map((r) => [r.material, r.quantity, r.supplier, r.recordedBy]),
    ).toEqual([['Coconut oil', 25, 'Synthetic Oils', 'Task 26 Staff']]);
    const all = await receipts();
    const file = await api()
      .get('/raw-materials/receipts/export')
      .set({ ...as(staff), Accept: XLSX_TYPE })
      .buffer(true)
      .parse(binary);
    expect(file.headers['content-type']).toContain(XLSX_TYPE);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.body as ArrayBuffer);
    expect(wb.worksheets[0].rowCount).toBe(all.length + 1);
    expect((wb.worksheets[0].getRow(1).values as unknown[]).slice(1)).toEqual([
      'Date received',
      'Material',
      'Quantity',
      'Unit',
      'Supplier',
      'Note',
      'Recorded by',
    ]);
  });

  it('R8 Excel import as Staff: template → check → import; problems by row; the same file again adds nothing', async () => {
    const t = await api()
      .get('/imports/raw-materials/template')
      .set(as(staff))
      .buffer(true)
      .parse(binary);
    expect(t.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(t.body as ArrayBuffer);
    const rows: (string | number)[][] = [
      ['Coconut oil', 10, 'kg', '2026-12-05', 'Synthetic Oils', ''],
      ['Shea butter', 2.5, 'kg', '2026-12-05', '', 'first drum'],
      ['Shea butter', 500, 'g', '05/12/2026', '', ''],
      ['Shea butter', 500, 'g', '05/12/2026', '', 'second equal drum'],
      ['Coconut oil', 1, 'L', '2026-12-05', '', ''],
      ['Coconut oil', -3, 'kg', '2026-12-05', '', ''],
      ['Coconut oil', 1, 'kg', '2099-01-01', '', ''],
    ];
    rows.forEach((r, i) => (wb.worksheets[0].getRow(3 + i).values = r));
    const file = Buffer.from(await wb.xlsx.writeBuffer());
    const upload = async (confirm: boolean) => {
      const r = await api()
        .post('/imports/raw-materials')
        .set(as(staff))
        .field('confirm', String(confirm))
        .attach('file', file, 'raw.xlsx');
      expect(r.status).toBe(201);
      return body<ImportResult>(r);
    };
    const before = (await receipts()).length;
    const dry = await upload(false);
    expect(dry.summary).toMatchObject({ new: 4, errors: 3, imported: 0 });
    expect((await receipts()).length).toBe(before);
    expect(dry.lines.find((l) => l.row === 7)!.messages.join()).toMatch(
      /cannot be converted/,
    );
    expect(dry.lines.find((l) => l.row === 9)!.messages.join()).toMatch(
      /future/,
    );
    const oil = (await one('Coconut oil')).received;
    expect((await upload(true)).summary.imported).toBe(4);
    expect(await one('Shea butter')).toMatchObject({ unit: 'KG', onHand: 3.5 });
    expect((await one('Coconut oil')).received).toBeCloseTo(oil + 10, 5);
    const again = await upload(true);
    expect(again.summary).toMatchObject({ new: 0, unchanged: 4, imported: 0 });
    expect((await receipts()).length).toBe(before + 4);
  });

  it('R9 two people receiving the same new material at once: one material, both arrivals', async () => {
    const both = await Promise.all(
      [1, 2].map((quantity) =>
        receive({ materialName: 'Neem powder', quantity, unit: 'KG' }),
      ),
    );
    expect(both.map((r) => r.status)).toEqual([201, 201]);
    expect((await list('neem')).map((m) => m.onHand)).toEqual([3]);
  });
});
