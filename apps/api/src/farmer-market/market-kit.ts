import { NotFoundException } from '@nestjs/common';
import PDFDocument from 'pdfkit';

import { dayDmy } from '../common/ist';
import { productLabel } from '../common/shared-stock';
import { PrismaService } from '../prisma/prisma.service';

/**
 * TASK-29: the market on paper, when the system can't be used at the stall. The columns are the
 * fields of "Enter results from the sheet", in the same order, so typing it in is copying.
 */
export interface KitTable {
  title: string;
  hint: string;
  /** Width share per column; the texts of an empty cell are written by hand. */
  columns: { name: string; width: number }[];
  rows: string[][];
}
export interface KitCar {
  name: string;
  tables: KitTable[];
}

export const HOW_THEY_PAID =
  'Cash / UPI received / UPI not yet / Card / Pay later / Not collected';
const TALLY = '□□□□□ □□□□□ □□□□□ □□□□□';

export async function marketKit(prisma: PrismaService, marketDayId: string) {
  const day = await prisma.marketDay.findUnique({
    where: { id: marketDayId },
    include: {
      routes: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
      pickupPoints: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
      orders: {
        where: { orderType: 'PRE_ORDER', status: 'OPEN' },
        include: { items: { include: { product: true } } },
        orderBy: { customerName: 'asc' },
      },
      marketStocks: { include: { product: true, batch: true } },
    },
  });
  if (!day) throw new NotFoundException('Market day not found');
  const cars: KitCar[] = day.routes.map((route) => {
    const stops = day.pickupPoints.filter((p) => p.routeId === route.id);
    const at = (id: string | null) => stops.findIndex((p) => p.id === id);
    const orders = day.orders
      .filter((o) => o.routeId === route.id)
      .sort((a, b) => at(a.pickupPointId) - at(b.pickupPointId));
    const stock = new Map<
      string,
      {
        label: string;
        batch: string;
        price: number;
        order: number;
        extra: number;
      }
    >();
    for (const s of day.marketStocks.filter((x) => x.routeId === route.id)) {
      const k = `${s.productId}|${s.batchId}`;
      const line = stock.get(k) ?? {
        label: productLabel(s.product),
        batch: s.batch.batchNumber,
        price: Number(s.product.sellingPrice),
        order: 0,
        extra: 0,
      };
      line[s.crate === 'ORDER' ? 'order' : 'extra'] += Number(s.quantitySent);
      stock.set(k, line);
    }
    return {
      name: route.name,
      tables: [
        {
          title: 'Pre-orders to hand over',
          hint: `Tick when paid. Write how: ${HOW_THEY_PAID}.`,
          columns: [
            { name: 'Pickup point', width: 13 },
            { name: 'Customer', width: 16 },
            { name: 'Mobile', width: 13 },
            { name: 'Items', width: 28 },
            { name: 'Amount (Rs.)', width: 10 },
            { name: 'Paid', width: 6 },
            { name: 'How they paid', width: 14 },
          ],
          rows: orders.map((o) => [
            stops[at(o.pickupPointId)]?.name ?? '',
            o.customerName ?? '',
            o.customerPhone ?? '',
            o.items
              .map((i) => `${Number(i.quantity)} x ${productLabel(i.product)}`)
              .join('\n'),
            o.items
              .reduce(
                (n, i) => n + Number(i.quantity) * Number(i.unitPrice ?? 0),
                0,
              )
              .toFixed(2),
            '□',
            '',
          ]),
        },
        {
          title: 'Extra crate: what was sold and what came back',
          hint: 'Mark one box for each piece sold to a walk-in. Came back = everything still in the car, with pre-orders nobody collected. Difference = sent - pre-orders handed over - sold - gifts - samples - damaged - came back.',
          columns: [
            { name: 'Product', width: 21 },
            { name: 'Batch', width: 11 },
            { name: 'Price (Rs.)', width: 7 },
            { name: 'Sent for orders', width: 7 },
            { name: 'Sent extra', width: 6 },
            { name: 'Sold: tick', width: 19 },
            { name: 'Sold', width: 5 },
            { name: 'Gift', width: 5 },
            { name: 'Sam-ple', width: 5 },
            { name: 'Dam-aged', width: 5 },
            { name: 'Came back', width: 6 },
            { name: 'Diff.', width: 5 },
          ],
          rows: [...stock.values()]
            .sort((a, b) => a.label.localeCompare(b.label))
            .map((s) => [
              s.label,
              s.batch,
              s.price.toFixed(2),
              String(s.order),
              String(s.extra),
              s.extra ? TALLY : '',
              '',
              '',
              '',
              '',
              '',
              '',
            ]),
        },
        {
          title: 'Money',
          hint: 'Count it once at the end of the day.',
          columns: [
            { name: 'How', width: 34 },
            { name: 'From pre-orders (Rs.)', width: 22 },
            { name: 'From walk-ins (Rs.)', width: 22 },
            { name: 'Total (Rs.)', width: 22 },
          ],
          rows: ['Cash', 'UPI', 'Card', 'Pay later', 'Total'].map((x) => [
            x,
            '',
            '',
            '',
          ]),
        },
      ],
    };
  });
  return {
    date: day.marketDate,
    heading: `${dayDmy(day.marketDate)}, ${day.venue}`,
    cars,
  };
}

/** One sheet per car and table, as Excel rows (a narrow column keeps its full name here). */
export const kitSheets = (kit: Awaited<ReturnType<typeof marketKit>>) =>
  kit.cars.flatMap((car) =>
    car.tables.map((t) => ({
      name: `${car.name} ${t.title.split(/[ :]/)[0]}`,
      rows: [
        [`${car.name}: ${t.title}`],
        [kit.heading],
        [t.hint],
        [],
        t.columns.map((c) => c.name.replace('-', '')),
        ...t.rows.map((r) =>
          r.map((v, i) =>
            /Amount|Price|Sent/.test(t.columns[i].name) && v !== ''
              ? Number(v)
              : v.replace(/\n/g, ', '),
          ),
        ),
      ] as (string | number | null)[][],
    })),
  );

const INK = '#1f1d1a';
const LINE = '#6b6b6b';
/** A4, black on white. Every car starts on a new page; a table's header repeats on each page. */
export function kitPdf(
  kit: Awaited<ReturnType<typeof marketKit>>,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 30,
      autoFirstPage: false,
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const left = 30;
    const width = 595.28 - 60;
    const bottom = 841.89 - 44;
    let y = 0;
    // The built-in PDF fonts have no box sign: boxes are drawn.
    const boxes = (text: string, x: number, top: number, w: number) => {
      let bx = x;
      let by = top;
      for (const ch of text) {
        if (ch === '□') {
          if (bx + 9 > x + w) {
            bx = x;
            by += 11;
          }
          doc.rect(bx, by, 7, 7).lineWidth(0.7).stroke(INK);
        }
        bx += ch === '□' ? 9.5 : 4;
      }
    };
    for (const car of kit.cars) {
      const page = () => {
        doc.addPage();
        doc
          .font('Helvetica-Bold')
          .fontSize(15)
          .fillColor(INK)
          .text(`${car.name}: market sheet`, left, 30, { width });
        doc.font('Helvetica').fontSize(10).text(kit.heading, left, 50, {
          width,
        });
        y = 72;
      };
      page();
      for (const t of car.tables) {
        const share = t.columns.reduce((n, c) => n + c.width, 0);
        const w = t.columns.map((c) => (c.width / share) * width);
        const size = t.columns.length > 8 ? 8 : 9;
        const height = (cells: string[], bold: boolean) => {
          doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size);
          const lines = cells.map((c, i) =>
            c.includes('□')
              ? c.length > 1
                ? 24
                : 10
              : doc.heightOfString(c || ' ', { width: w[i] - 6 }),
          );
          return Math.max(bold ? 16 : 24, ...lines.map((h) => h + 8));
        };
        const row = (cells: string[], bold: boolean) => {
          const h = height(cells, bold);
          let x = left;
          cells.forEach((c, i) => {
            doc.rect(x, y, w[i], h).lineWidth(0.6).stroke(LINE);
            if (c.includes('□')) boxes(c, x + 4, y + 6, w[i] - 6);
            else
              doc
                .font(bold ? 'Helvetica-Bold' : 'Helvetica')
                .fontSize(size)
                .fillColor(INK)
                .text(c, x + 3, y + 5, { width: w[i] - 6 });
            x += w[i];
          });
          y += h;
        };
        const names = t.columns.map((c) => c.name);
        const head = () => row(names, true);
        // Keep the title, the header and one row together.
        const first = t.rows[0] ? height(t.rows[0], false) : 24;
        if (y + 60 + first > bottom) page();
        doc
          .font('Helvetica-Bold')
          .fontSize(12)
          .fillColor(INK)
          .text(t.title, left, y, { width });
        y = doc.y + 1;
        doc.font('Helvetica').fontSize(8.5).text(t.hint, left, y, { width });
        y = doc.y + 4;
        head();
        if (!t.rows.length)
          row(
            names.map((_, i) => (i ? '' : 'None')),
            false,
          );
        for (const r of t.rows) {
          if (y + height(r, false) > bottom) {
            page();
            head();
          }
          row(r, false);
        }
        y += 16;
      }
      if (y + 40 > bottom) page();
      doc
        .font('Helvetica')
        .fontSize(10)
        .text(
          'Note if something is different: ________________________________________________   Name: ____________________',
          left,
          y + 10,
          { width },
        );
    }
    const pages = doc.bufferedPageRange();
    for (let i = 0; i < pages.count; i++) {
      doc.switchToPage(i);
      doc
        .font('Helvetica')
        .fontSize(8)
        .text(`Page ${i + 1} of ${pages.count}`, left, 841.89 - 42, {
          width,
          align: 'right',
          lineBreak: false,
        });
    }
    doc.end();
  });
}
