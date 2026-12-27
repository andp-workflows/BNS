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
import { type FormMapping, likeness } from './services/form-import.service';

/**
 * TASK-27 farmers market e2e: one shared stock, cars and pickup points, the Google Form, corrections,
 * loading, handover, closing with a count, day report. TASK27_E2E=1 on a disposable database;
 * made-up data only.
 */
const describeDatabase =
  process.env.TASK27_E2E === '1' ? describe : describe.skip;
jest.setTimeout(240_000);

type Res = request.Response;
const body = <T>(r: Res) => (r.body as { data: T }).data;
const message = (r: Res) => String((r.body as { message?: unknown }).message);

interface Board {
  day: { status: string };
  routes: { id: string; name: string; toLoad: number; inCar: number }[];
  pickupPoints: { id: string; name: string; routeId: string }[];
  products: {
    productId: string;
    left: number;
    soldOut: boolean;
    runningLow: boolean;
    preOrdered: number;
  }[];
  preOrders: Pre[];
  counts: { preOrders: number; handedOver: number };
}
interface Pre {
  id: string;
  status: string;
  customerName: string;
  amount: number;
  due: number;
  upiPending: number;
  car: string;
  pickupPoint: string;
  cancelReason: string | null;
}
interface Section {
  name: string;
  rows: {
    product: string;
    opening: number | null;
    sentOrders: number;
    sentExtra: number;
    handedOver: number;
    walkIn: number;
    returned: number;
    difference: number;
  }[];
  money: Record<string, number>;
  preOrders: { handedOver: number; uncollected: number };
}

describeDatabase('TASK-27 farmers market (e2e)', () => {
  const prisma = new PrismaClient();
  const password = `Pw-${Math.random().toString(36).slice(2, 12)}A1`;
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  let brush: string;
  let soap: string;
  let brushLot: string;
  let next = 1;

  const api = () => request(app.getHttpServer());
  const send = (
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
    data?: object,
    token = owner,
  ) =>
    api()
      [method](`/farmer-market/${path}`)
      .set({ Authorization: `Bearer ${token}` })
      .send(data);
  const ok = async <T>(r: request.Test): Promise<T> => {
    const res = await r;
    if (res.status >= 400) throw new Error(`${res.status} ${message(res)}`);
    return body<T>(res);
  };
  const board = (id: string) =>
    ok<Board>(send('get', `market-days/${id}/board`));
  const newDay = (
    points: { name: string; car?: string }[] = [
      { name: 'Montvert', car: 'Car 1' },
      { name: 'Rohi', car: 'Car 1' },
    ],
  ) =>
    ok<{ id: string; venue: string }>(
      send('post', 'market-days', {
        marketDate: `2027-01-${String(next++).padStart(2, '0')}`,
        pickupPoints: points,
      }),
    );
  const product = async (name: string, price: number, stock: number) => {
    const p = await prisma.product.create({
      data: {
        sku: `T27-${name.replace(/\W/g, '').toUpperCase()}`,
        productName: name,
        variantOrSize: '',
        category: 'Test',
        normalizedKey: `${name.toLowerCase()}|`,
        sellingPrice: price,
      },
    });
    const b = await prisma.batch.create({
      data: {
        productId: p.id,
        batchNumber: `B-${p.sku}`,
        expiryDate: new Date('2028-12-01'),
        plannedQuantity: stock,
        batchOwnerId: (await prisma.user.findFirstOrThrow()).id,
        currentQuantity: stock,
      },
    });
    return { id: p.id, lot: b.id };
  };
  const pre = (
    day: string,
    name: string,
    phone: string,
    productId: string,
    quantity: number,
    extra: object = {},
    token = owner,
  ) =>
    send(
      'post',
      `market-days/${day}/pre-orders`,
      {
        customerName: name,
        customerPhone: phone,
        items: [{ productId, quantity }],
        ...extra,
      },
      token,
    );
  const start = (id: string) =>
    ok(send('patch', `market-days/${id}/status`, { status: 'LOCKED' }, staff));
  const walkIn = (
    day: string,
    productId: string,
    batchId: string,
    quantity: number,
    extra: object = {},
  ) =>
    send(
      'post',
      `market-days/${day}/walk-in`,
      {
        lines: [{ productId, batchId, quantity }],
        payment: { status: 'PAID', mode: 'CASH' },
        ...extra,
      },
      staff,
    );
  const stock = async (lot: string) =>
    Number(
      (await prisma.batch.findUniqueOrThrow({ where: { id: lot } }))
        .currentQuantity,
    );
  const preview = (day: string, csv: string) =>
    api()
      .post(`/farmer-market/market-days/${day}/form-import/preview`)
      .set({ Authorization: `Bearer ${owner}` })
      .attach('file', Buffer.from(csv), 'answers.csv');
  const importForm = (
    day: string,
    csv: string,
    mapping: FormMapping,
    confirm: boolean,
  ) =>
    api()
      .post(`/farmer-market/market-days/${day}/form-import`)
      .set({ Authorization: `Bearer ${owner}` })
      .field('mapping', JSON.stringify(mapping))
      .field('confirm', String(confirm))
      .attach('file', Buffer.from(csv), 'answers.csv');
  interface Preview {
    needsYou: number;
    columns: (FormMapping['columns'][number] & { sure: boolean })[];
    pickupPoints: { value: string; pickupPointId: string | null }[];
    items: { value: string; productId: string | null }[];
  }
  const toMapping = (p: Preview): FormMapping => ({
    columns: p.columns,
    pickupPoints: Object.fromEntries(
      p.pickupPoints.map((x) => [x.value, x.pickupPointId]),
    ),
    items: Object.fromEntries(p.items.map((x) => [x.value, x.productId])),
  });
  interface Run {
    summary: { answers: number; new: number; same: number; problems: number };
    lines: { status: string; message: string; soldOut?: boolean }[];
  }

  beforeAll(async () => {
    const hash = await bcrypt.hash(password, 10);
    for (const [email, role] of [
      ['t27-owner@example.com', 'ADMIN'],
      ['t27-staff@example.com', 'EMPLOYEE'],
    ] as const)
      await prisma.user.create({
        data: { fullName: `Test ${role}`, email, password: hash, role },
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
    const login = async (email: string) =>
      body<{ accessToken: string }>(
        await api().post('/auth/login').send({ email, password }),
      ).accessToken;
    owner = await login('t27-owner@example.com');
    staff = await login('t27-staff@example.com');
    const b = await product('Bamboo toothbrush', 60, 10);
    brush = b.id;
    brushLot = b.lot;
    soap = (await product('Anantmool soap', 150, 20)).id;
  });
  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  it('A-PLAN a day starts with its cars and pickup points; names are remembered; Staff can’t plan', async () => {
    const d = await newDay([
      { name: 'Montvert', car: 'Car 1' },
      { name: 'Rohi', car: 'Car 2' },
    ]);
    expect(d.venue).toBe('Montvert / Rohi');
    let b = await board(d.id);
    expect(b.routes.map((r) => r.name)).toEqual(['Car 1', 'Car 2']);
    await ok(
      send('post', `market-days/${d.id}/pickup-points`, {
        name: 'Aundh gate',
        pickupTime: '10:30',
        car: 'Car 3',
      }),
    );
    b = await board(d.id);
    expect(b.routes).toHaveLength(3);
    const same = await send('post', `market-days/${d.id}/pickup-points`, {
      name: 'rohi',
    });
    expect([same.status, message(same)]).toEqual([
      409,
      'rohi is already on this market day. Choose another name.',
    ]);
    expect(
      (
        await send(
          'post',
          `market-days/${d.id}/pickup-points`,
          { name: 'X' },
          staff,
        )
      ).status,
    ).toBe(403);
    const names = await ok<{ name: string }[]>(
      send('get', 'pickup-point-names', undefined, staff),
    );
    expect(names.map((n) => n.name)).toEqual([
      'Aundh gate',
      'Montvert',
      'Rohi',
    ]);
    // An empty point can go; the last one can't.
    const p = b.pickupPoints.find((x) => x.name === 'Aundh gate')!;
    await ok(send('delete', `pickup-points/${p.id}`));
  });

  it('A-RES 10 in stock is 10 across all markets, the website and orders; cancelling gives it back', async () => {
    const [a, b] = [await newDay(), await newDay()];
    const first = await ok<Pre>(
      pre(a.id, 'Asha Test', '+91 90000 00001', brush, 8),
    );
    const over = await pre(b.id, 'Bela Test', '9000000002', brush, 3);
    expect([over.status, message(over)]).toEqual([
      409,
      'Only 2 Bamboo toothbrush left across all markets.',
    ]);
    await ok(pre(b.id, 'Bela Test', '9000000002', brush, 2));
    const none = await pre(a.id, 'Chitra Test', '9000000003', brush, 1);
    expect(message(none)).toBe(
      'Bamboo toothbrush is sold out across all markets.',
    );
    for (const d of [a, b]) {
      const row = (await board(d.id)).products.find(
        (p) => p.productId === brush,
      )!;
      expect([row.left, row.soldOut]).toEqual([0, true]);
    }
    const shop = body<{ available: number }[]>(
      await api()
        .get(`/orders/availability?productIds=${brush}`)
        .set({ Authorization: `Bearer ${staff}` }),
    );
    expect(shop[0].available).toBe(0);
    // Two at the same time for the last units: only one gets them.
    await ok(
      send('post', `pre-orders/${first.id}/cancel`, {
        reason: 'Changed plans',
      }),
    );
    const pair = await Promise.all([
      pre(a.id, 'Dev Test', '9000000004', brush, 5),
      pre(b.id, 'Esha Test', '9000000005', brush, 5),
    ]);
    expect(pair.map((r) => r.status).sort()).toEqual([201, 409]);
    for (const d of [a, b])
      for (const o of (await board(d.id)).preOrders)
        if (o.status === 'OPEN')
          await ok(send('post', `pre-orders/${o.id}/cancel`, {}));
  });

  it('A-LIST the day’s product list: limit, copy from last market, Google Form file marks sold out', async () => {
    const a = await newDay();
    await ok(
      send('put', `market-days/${a.id}/products`, {
        items: [{ productId: soap, cap: 4 }, { productId: brush }],
      }),
    );
    await ok(pre(a.id, 'Asha Test', '9000000001', soap, 3));
    expect(message(await pre(a.id, 'Bela Test', '9000000002', soap, 2))).toBe(
      'Only 1 Anantmool soap left for this market (limit 4).',
    );
    const low = (await board(a.id)).products.find((p) => p.productId === soap)!;
    expect([low.left, low.runningLow]).toEqual([1, true]);
    await ok(pre(a.id, 'Bela Test', '9000000002', soap, 1));
    const csv = await send(
      'get',
      `market-days/${a.id}/products/google-form/csv`,
    ).buffer();
    const text = csv.text || (csv.body as Buffer).toString();
    expect(text).toContain('Anantmool soap: ₹150');
    expect(text).toContain('Sold out: remove from your Google Form');
    const stay = await send('put', `market-days/${a.id}/products`, {
      items: [{ productId: brush }],
    });
    expect(message(stay)).toContain('already has pre-orders');
    const b = await newDay();
    const c = await ok<{ products: number }>(
      send('post', `market-days/${b.id}/products/copy-last`),
    );
    expect(c.products).toBe(2);
    const other = await product('Not offered', 10, 5);
    expect(
      message(await pre(b.id, 'Asha Test', '9000000001', other.id, 1)),
    ).toContain('not on this market’s product list');
    for (const o of (await board(a.id)).preOrders)
      await ok(send('post', `pre-orders/${o.id}/cancel`, {}));
  });

  it('A-EDIT a correction changes customer, pickup point and items, keeps the price, and is in Activity', async () => {
    const d = await newDay();
    const o = await ok<Pre>(pre(d.id, 'Asha Test', '09000000001', brush, 2));
    await prisma.product.update({
      where: { id: brush },
      data: { sellingPrice: 75 },
    });
    const rohi = (await board(d.id)).pickupPoints.find(
      (p) => p.name === 'Rohi',
    )!;
    const edited = await ok<Pre>(
      send('patch', `pre-orders/${o.id}`, {
        customerName: 'Asha Test',
        customerPhone: '9000000001',
        pickupPointId: rohi.id,
        items: [
          { productId: brush, quantity: 3 },
          { productId: soap, quantity: 1 },
        ],
      }),
    );
    expect([edited.pickupPoint, edited.amount]).toEqual(['Rohi', 330]);
    await prisma.product.update({
      where: { id: brush },
      data: { sellingPrice: 60 },
    });
    const bad = await pre(d.id, 'Bela Test', '12345', brush, 1);
    expect(message(bad)).toContain('Mobile number: 10 digits');
    const log = await prisma.auditLog.findMany({
      where: { entityId: o.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(log.map((l) => l.action)).toEqual([
      'pre-order.create',
      'pre-order.edit',
    ]);
    await ok(send('post', `pre-orders/${o.id}/cancel`, {}));
    const again = await send('post', `pre-orders/${o.id}/cancel`, {});
    expect([again.status, message(again)]).toEqual([
      409,
      'This pre-order was cancelled. Add a new one instead.',
    ]);
  });

  it('A-FORM the Google Form file: matching remembered, over-stock flagged, a second upload adds nothing; long format too', async () => {
    const d = await newDay();
    const head =
      'Timestamp,Name,Contact Number,Pick-Up Point,Order [Bamboo toothbrushes: ₹60],Order [Anantmool soap: ₹150]';
    const csv = [
      head,
      '12/28/2026 9:00:00,Asha Test,9000000001,Montvert (10:30 am),2,1',
      '12/28/2026 9:05:00,Bela Test,+91 90000 00002,Rohi,7,',
      '12/28/2026 9:10:00,Chitra Test,9000000003,Rohi,5,',
      '12/28/2026 9:15:00,Dev Test,12345,Rohi,1,',
      '12/28/2026 9:20:00,Asha Test,9000000001,Montvert (10:30 am),3,1',
      '12/28/2026 9:25:00,Esha Test,9000000005,Somewhere,1,',
    ].join('\n');
    const p = body<Preview>(await preview(d.id, csv));
    expect(p.columns.map((c) => c.use)).toEqual([
      'timestamp',
      'name',
      'phone',
      'pickup',
      'product',
      'product',
    ]);
    expect(p.columns.map((c) => c.productId ?? null).slice(4)).toEqual([
      brush,
      soap,
    ]);
    const check = body<Run>(await importForm(d.id, csv, toMapping(p), false));
    expect(check.summary).toEqual({ answers: 6, new: 2, same: 0, problems: 4 });
    expect((await board(d.id)).counts.preOrders).toBe(0); // a check writes nothing
    expect(check.lines[2]).toMatchObject({ status: 'PROBLEM', soldOut: true });
    expect(check.lines[2].message).toContain(
      'Only 1 Bamboo toothbrush left across all markets.',
    );
    expect(check.lines[3].message).toContain('not a 10-digit mobile number');
    expect(check.lines[4].message).toContain('already has a pre-order');
    expect(check.lines[5].message).toContain('not a pickup point');
    const done = body<Run>(await importForm(d.id, csv, toMapping(p), true));
    expect(done.summary).toEqual(check.summary);
    const twice = body<Run>(await importForm(d.id, csv, toMapping(p), true));
    expect(twice.summary).toEqual({ answers: 6, new: 0, same: 2, problems: 4 });
    expect((await board(d.id)).counts.preOrders).toBe(2);
    // Next week the same form needs no matching.
    const d2 = await newDay();
    const again = body<Preview>(
      await preview(d2.id, csv.split('\n').slice(0, 3).join('\n')),
    );
    expect(again.needsYou).toBe(0);
    // Long: one row per item.
    const long = [
      'Timestamp,Name,Mobile,Pickup point,Item,Quantity',
      '1,Farah Test,9000000006,Rohi,Anantmool soap,2',
      '1,Farah Test,9000000006,Rohi,Bamboo toothbrush,1',
    ].join('\n');
    const lp = body<Preview>(await preview(d2.id, long));
    const lr = body<Run>(await importForm(d2.id, long, toMapping(lp), true));
    expect(lr.summary).toMatchObject({ answers: 1, new: 1 });
    expect((await board(d2.id)).preOrders[0].amount).toBe(360);
    // 25 g and 250 g are never mixed up.
    expect(likeness('Indigo powder 25 gms', 'Indigo powder 250 g')).toBe(0);
    expect(likeness('Indigo powder 25gms', 'Indigo Powder 25 g')).toBe(1);
    for (const x of [d, d2])
      for (const o of (await board(x.id)).preOrders)
        await ok(send('post', `pre-orders/${o.id}/cancel`, {}));
  });

  it('A-WALK before the start and after the end, the message says what to do', async () => {
    const d = await newDay();
    const early = await walkIn(d.id, brush, brushLot, 1);
    expect([early.status, message(early)]).toEqual([
      409,
      'Selling starts when you tap Start market.',
    ]);
    await start(d.id);
    const late = await pre(d.id, 'Asha Test', '9000000001', brush, 1);
    expect(message(late)).toContain('Sell it as a walk-in instead');
    const { id } = (await board(d.id)).routes[0];
    await ok(
      send('post', `market-days/${d.id}/routes/${id}/close`, { counts: [] }),
    );
    expect(message(await walkIn(d.id, brush, brushLot, 1))).toBe(
      'This market day is closed.',
    );
  });

  it('A-CAR + A-CLOSE + A-REPORT two cars: load, hand over, sell, count, close (the 25 Dec failure)', async () => {
    const before = await stock(brushLot);
    const d = await newDay([
      { name: 'Montvert', car: 'Car 1' },
      { name: 'Rohi', car: 'Car 2' },
    ]);
    const b = await board(d.id);
    const [car1, car2] = b.routes;
    const [montvert, rohi] = b.pickupPoints;
    const asha = await ok<Pre>(
      pre(d.id, 'Asha Test', '9000000001', brush, 3, {
        pickupPointId: montvert.id,
      }),
    );
    const bela = await ok<Pre>(
      pre(d.id, 'Bela Test', '9000000002', brush, 2, {
        pickupPointId: rohi.id,
      }),
    );
    const plan = await ok<{
      routes: { orderCrate: { toLoad: number }[] }[];
    }>(send('get', `market-days/${d.id}/load-plan`, undefined, staff));
    expect(plan.routes.map((r) => r.orderCrate[0]?.toLoad)).toEqual([3, 2]);
    // Orders + 2 extra in Car 1. Loading twice puts nothing in twice.
    const load = (route: string, data: object) =>
      send('post', `market-days/${d.id}/routes/${route}/load`, data, staff);
    await ok(
      load(car1.id, {
        orders: true,
        extras: [{ productId: brush, quantity: 2 }],
      }),
    );
    expect(await ok(load(car1.id, { orders: true }))).toMatchObject({
      orders: 0,
    });
    const tooMany = await load(car2.id, {
      extras: [{ productId: brush, quantity: 4 }],
    });
    expect([tooMany.status, message(tooMany)]).toEqual([
      409,
      'Only 3 Bamboo toothbrush in stock, 4 needed. Pack more, or change the pre-orders.',
    ]);
    await ok(load(car2.id, { orders: true }));
    const notYet = await send(
      'post',
      `pre-orders/${asha.id}/hand-over`,
      { payment: 'UPI' },
      staff,
    );
    expect(message(notYet)).toBe(
      'Handing over starts when you tap Start market.',
    );
    await start(d.id);
    // Car 1 has 5: 3 are Asha's, 2 are for sale. Car 2 has none for sale.
    const kept = await walkIn(d.id, brush, brushLot, 3, { routeId: car1.id });
    expect(message(kept)).toBe(
      'Only 2 Bamboo toothbrush left to sell in Car 1: 3 are kept for pre-orders.',
    );
    await ok(
      walkIn(d.id, brush, brushLot, 1, {
        routeId: car1.id,
        pickupPointId: montvert.id,
      }),
    );
    expect(
      (await walkIn(d.id, brush, brushLot, 1, { routeId: car2.id })).status,
    ).toBe(400);
    const given = await ok<Pre>(
      send(
        'post',
        `pre-orders/${asha.id}/hand-over`,
        { payment: 'UPI' },
        staff,
      ),
    );
    expect([given.status, given.due, given.upiPending]).toEqual([
      'COMPLETED',
      180,
      180,
    ]);
    const twice = await send(
      'post',
      `pre-orders/${asha.id}/hand-over`,
      { payment: 'CASH' },
      staff,
    );
    expect(message(twice)).toBe('This pre-order was already handed over.');
    await ok(send('post', `orders/${asha.id}/payment-received`, {}, staff));
    // Close day before the cars: says which ones.
    const early = await send('post', `market-days/${d.id}/close`, {}, staff);
    expect([early.status, message(early)]).toEqual([
      409,
      'Close Car 1 and Car 2 first: count what came back.',
    ]);
    interface Preview2 {
      lines: { productId: string; batchId: string; expected: number }[];
      uncollected: unknown[];
    }
    const count = (id: string) =>
      ok<Preview2>(
        send('get', `market-days/${d.id}/routes/${id}/close`, undefined, staff),
      );
    const close = (id: string, data: object) =>
      send('post', `market-days/${d.id}/routes/${id}/close`, data, staff);
    const c1 = await count(car1.id);
    expect(c1.lines.map((l) => l.expected)).toEqual([1]);
    const line = { productId: brush, batchId: brushLot };
    expect(message(await close(car1.id, { counts: [] }))).toBe(
      'Count what came back for: Bamboo toothbrush.',
    );
    const noNote = await close(car1.id, { counts: [{ ...line, counted: 0 }] });
    expect(message(noNote)).toBe(
      'The count is different (Bamboo toothbrush: 1 missing). Write a short note, then close.',
    );
    await ok(
      close(car1.id, {
        counts: [{ ...line, counted: 0 }],
        note: 'One was lost on the way',
      }),
    );
    // Bela never came: 2 go back into stock.
    expect((await count(car2.id)).uncollected).toHaveLength(1);
    await ok(
      close(car2.id, {
        counts: [{ ...line, counted: 2 }],
        uncollected: 'RETURN',
      }),
    );
    const report = await ok<{
      status: string;
      combined: Section;
      cars: Section[];
      pickupPoints: Section[];
    }>(send('post', `market-days/${d.id}/close`, {}, staff));
    expect(report.status).toBe('CLOSED');
    expect(report.combined.rows[0]).toMatchObject({
      opening: before,
      sentOrders: 5,
      sentExtra: 2,
      handedOver: 3,
      walkIn: 1,
      returned: 2,
      difference: 1,
    });
    expect(report.cars.map((c) => c.rows[0].difference)).toEqual([1, 0]);
    // The dashboard's "closed with a difference" reads this.
    const closed = await prisma.auditLog.findFirstOrThrow({
      where: { entityId: d.id, action: 'market-day.status' },
      orderBy: { createdAt: 'desc' },
    });
    expect(closed.after).toMatchObject({
      status: 'CLOSED',
      unaccounted: [{ remaining: 1 }],
    });
    expect(report.pickupPoints[0].rows[0]).toMatchObject({
      handedOver: 3,
      walkIn: 1,
    });
    expect(report.combined.money).toMatchObject({
      cash: 60,
      upi: 180,
      upiPending: 0,
      total: 240,
    });
    expect(report.combined.preOrders).toMatchObject({
      handedOver: 1,
      uncollected: 1,
    });
    expect(await stock(brushLot)).toBe(before - 5);
    expect((await ok<Pre>(send('get', `pre-orders/${bela.id}`))).status).toBe(
      'CANCELLED',
    );
    // The Excel has a sheet for all, each car and each pickup point.
    const file = await send('get', `market-days/${d.id}/report/xlsx`)
      .buffer()
      .parse((res, cb) => {
        const parts: Buffer[] = [];
        res.on('data', (c: Buffer) => parts.push(c));
        res.on('end', () => cb(null, Buffer.concat(parts)));
      });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.body as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'All cars',
      'Car 1',
      'Car 2',
      'At Montvert',
      'At Rohi',
    ]);
    const print = await api()
      .get(`/reports/print/car-packing/${d.id}`)
      .set({ Authorization: `Bearer ${staff}` });
    expect(print.text).toContain('Packing list: Car 1');
  });

  it('A-CARRY uncollected pre-orders can move to the next market day; one car closes the day', async () => {
    const lot = await product('Copper bottle', 500, 4);
    const [d, later] = [await newDay(), await newDay()];
    const o = await ok<Pre>(pre(d.id, 'Asha Test', '9000000001', lot.id, 4));
    const car = (await board(d.id)).routes[0].id;
    await ok(
      send('post', `market-days/${d.id}/routes/${car}/load`, { orders: true }),
    );
    await start(d.id);
    const r = await ok<{ dayClosed: boolean; movedTo: string }>(
      send('post', `market-days/${d.id}/routes/${car}/close`, {
        counts: [{ productId: lot.id, batchId: lot.lot, counted: 4 }],
        uncollected: 'CARRY',
      }),
    );
    expect(r).toMatchObject({ dayClosed: true, movedTo: later.id });
    expect(
      (await ok<Pre>(send('get', `pre-orders/${o.id}`))).cancelReason,
    ).toContain('moved to');
    const moved = (await board(later.id)).preOrders[0];
    expect([moved.customerName, moved.status, moved.pickupPoint]).toEqual([
      'Asha Test',
      'OPEN',
      'Montvert',
    ]);
  });

  it('P-PAPER (TASK-29) the same market from the paper sheet gives the same report, money and stock as live', async () => {
    const past = '2026-12-19'; // entered later: the records carry the market date
    const play = async (name: string, how: 'live' | 'paper') => {
      const soap = await product(`${name} soap`, 105, 8);
      const oil = await product(`${name} oil`, 145, 6);
      const newer = await prisma.batch.create({
        data: {
          productId: soap.id,
          batchNumber: `B2-${name}`,
          expiryDate: new Date('2029-12-01'),
          plannedQuantity: 10,
          batchOwnerId: (await prisma.user.findFirstOrThrow()).id,
          currentQuantity: 10,
        },
      });
      const d = await ok<{ id: string }>(
        send('post', 'market-days', {
          marketDate: past,
          venue: `${name} market`,
          pickupPoints: [
            { name: `${name} Montvert`, car: 'Car 1' },
            { name: `${name} Rohi`, car: 'Car 2' },
          ],
        }),
      );
      const b = await board(d.id);
      const [car, car2] = b.routes;
      const order = (who: string, phone: string, id: string, n: number) =>
        ok<Pre>(
          pre(d.id, who, phone, id, n, { pickupPointId: b.pickupPoints[0].id }),
        );
      const o = {
        asha: await order('Asha Test', '9000000001', soap.id, 3),
        bela: await order('Bela Test', '9000000002', oil.id, 2),
        chitra: await order('Chitra Test', '9000000003', soap.id, 1),
        dev: await order('Dev Test', '9000000004', oil.id, 1),
        esha: await order('Esha Test', '9000000005', soap.id, 1),
      };
      await ok(
        send('post', `market-days/${d.id}/routes/${car.id}/load`, {
          orders: true,
          extras: [
            { productId: soap.id, quantity: 9 },
            { productId: oil.id, quantity: 3 },
          ],
        }),
      );
      // In the car: soap 8 (old batch) + 6 (new batch), oil 6.
      const old = { productId: soap.id, batchId: soap.lot };
      const young = { productId: soap.id, batchId: newer.id };
      const oils = { productId: oil.id, batchId: oil.lot };
      const url = `market-days/${d.id}/routes/${car.id}`;
      const none = { sold: 0, gift: 0, sample: 0, damage: 0 };
      const sheet = {
        orders: [
          { id: o.asha.id, result: 'UPI' },
          { id: o.bela.id, result: 'NOT_COLLECTED' },
          { id: o.chitra.id, result: 'CARD' },
          { id: o.dev.id, result: 'PAY_LATER' },
          { id: o.esha.id, result: 'UPI_PENDING' },
        ],
        lines: [
          { ...old, ...none, sold: 3, counted: 0 },
          { ...young, ...none, sold: 1, gift: 1, damage: 1, counted: 2 },
          { ...oils, ...none, sold: 2, sample: 1, counted: 2 },
        ],
        // 4 soap = 420 cash; 2 oil = 290: 145 by UPI, 145 still to pay.
        money: { cash: 420, upi: 145, card: 0 },
        note: 'One soap was lost',
        uncollected: 'RETURN',
      };
      if (how === 'paper') {
        const enter = (data: object, token = owner) =>
          send('post', `${url}/paper`, { ...sheet, ...data }, token);
        expect(message(await enter({}))).toContain('Tap Start market first');
        await start(d.id);
        expect((await enter({}, staff)).status).toBe(403);
        // Every mistake says what to look at, and writes nothing.
        expect(message(await enter({ orders: sheet.orders.slice(1) }))).toBe(
          'Choose what happened with: Asha Test.',
        );
        expect(
          message(await enter({ money: { cash: 800, upi: 0, card: 0 } })),
        ).toBe(
          'The walk-in money is ₹90 more than what was sold (₹710). Check the sold numbers and the money.',
        );
        expect(message(await enter({ note: undefined }))).toContain(
          'Write a short note',
        );
        expect(
          message(
            await enter({
              lines: [
                { ...old, ...none, sold: 9, counted: 0 },
                ...sheet.lines.slice(1),
              ],
            }),
          ),
        ).toContain('9 sold or given away, but only 8 in Car 1');
        expect(
          message(
            await enter({
              lines: [
                { ...old, ...none, sold: 8, counted: 0 },
                { ...young, ...none, sold: 4, counted: 0 },
                sheet.lines[2],
              ],
            }),
          ),
        ).toContain('choose Not collected');
        expect((await board(d.id)).counts.handedOver).toBe(0);
        expect(
          await prisma.sale.count({
            where: { farmerMarketOrder: { marketDayId: d.id } },
          }),
        ).toBe(0);
        await ok(enter({}));
        expect(message(await enter({}))).toBe('Car 1 is already closed.');
      } else {
        await start(d.id);
        const sell = (line: object, quantity: number, payment: object) =>
          ok(
            send('post', `market-days/${d.id}/walk-in`, {
              lines: [{ ...line, quantity }],
              payment,
              routeId: car.id,
              pickupPointId: b.pickupPoints[0].id,
            }),
          );
        const cash = { status: 'PAID', mode: 'CASH' };
        await sell(old, 3, cash);
        await sell(young, 1, cash);
        await sell(oils, 1, { status: 'PAID', mode: 'UPI' });
        await sell(oils, 1, { status: 'PENDING' });
        for (const [line, movementType] of [
          [young, 'GIFT'],
          [young, 'DAMAGED'],
          [oils, 'SAMPLE'],
        ] as const)
          await ok(
            send('post', 'market-movements', {
              marketDayId: d.id,
              routeId: car.id,
              ...line,
              movementType,
              quantity: 1,
            }),
          );
        for (const [id, payment] of [
          [o.asha.id, 'UPI'],
          [o.chitra.id, 'CARD'],
          [o.dev.id, 'PAY_LATER'],
          [o.esha.id, 'UPI'],
        ])
          await ok(send('post', `pre-orders/${id}/hand-over`, { payment }));
        await ok(send('post', `orders/${o.asha.id}/payment-received`, {}));
        await ok(
          send('post', `${url}/close`, {
            counts: [
              { ...old, counted: 0 },
              { ...young, counted: 2 },
              { ...oils, counted: 2 },
            ],
            note: sheet.note,
            uncollected: 'RETURN',
          }),
        );
      }
      await ok(
        send('post', `market-days/${d.id}/routes/${car2.id}/close`, {
          counts: [],
        }),
      );
      const report = await ok<object>(
        send('post', `market-days/${d.id}/close`, {}),
      );
      const sales = await prisma.sale.findMany({
        where: { farmerMarketOrder: { marketDayId: d.id } },
        include: { paymentTransactions: true },
      });
      return {
        // The same words once the names and ids of the two runs are taken out.
        report: JSON.parse(
          JSON.stringify(report)
            .replaceAll(name, 'X')
            .replace(/"(id|marketDayId|productId)":"[^"]*"/g, '"$1":""'),
        ) as unknown,
        stock: [
          await stock(soap.lot),
          await stock(newer.id),
          await stock(oil.lot),
        ],
        dates: new Set(
          sales.flatMap((x) => [
            x.createdAt.toISOString(),
            ...x.paymentTransactions.map((t) => t.paymentDate.toISOString()),
          ]),
        ),
      };
    };
    const live = await play('Live', 'live');
    const paper = await play('Paper', 'paper');
    expect(paper.report).toEqual(live.report);
    expect(paper.stock).toEqual(live.stock);
    expect([...paper.dates]).toEqual(['2026-12-19T12:30:00.000Z']);
    expect(
      (paper.report as { combined: Section }).combined.money,
    ).toMatchObject({ cash: 420, upi: 460, card: 105, upiPending: 105 });
  });

  it('P-KIT (TASK-29) the market kit: Owner only, one set of sheets per car, PDF and Excel', async () => {
    const lot = await product('Kit balm', 130, 9);
    const d = await newDay([
      { name: 'Montvert', car: 'Car 1' },
      { name: 'Rohi', car: 'Car 2' },
    ]);
    await ok(pre(d.id, 'Asha Test', '9000000001', lot.id, 2, {}));
    const [car1] = (await board(d.id)).routes;
    await ok(
      send('patch', `pre-orders/${(await board(d.id)).preOrders[0].id}`, {
        customerName: 'Asha Test',
        customerPhone: '9000000001',
        items: [{ productId: lot.id, quantity: 2 }],
        pickupPointId: (await board(d.id)).pickupPoints[0].id,
      }),
    );
    await ok(
      send('post', `market-days/${d.id}/routes/${car1.id}/load`, {
        orders: true,
        extras: [{ productId: lot.id, quantity: 3 }],
      }),
    );
    const get = (kind: string, token = owner) =>
      send('get', `market-days/${d.id}/kit/${kind}`, undefined, token)
        .buffer()
        .parse((res, cb) => {
          const parts: Buffer[] = [];
          res.on('data', (c: Buffer) => parts.push(c));
          res.on('end', () => cb(null, Buffer.concat(parts)));
        });
    expect((await get('pdf', staff)).status).toBe(403);
    expect((await get('xlsx', staff)).status).toBe(403);
    const pdf = (await get('pdf')).body as Buffer;
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await get('xlsx')).body as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Car 1 Pre-orders',
      'Car 1 Extra',
      'Car 1 Money',
      'Car 2 Pre-orders',
      'Car 2 Extra',
      'Car 2 Money',
    ]);
    const cells = (n: number, row: number) =>
      (wb.worksheets[n].getRow(row).values as unknown[]).slice(1);
    expect(cells(0, 6).slice(0, 5)).toEqual([
      'Montvert',
      'Asha Test',
      '9000000001',
      '2 x Kit balm',
      260,
    ]);
    expect(cells(1, 6).slice(0, 5)).toEqual([
      'Kit balm',
      'B-T27-KITBALM',
      130,
      2,
      3,
    ]);
  });
});
