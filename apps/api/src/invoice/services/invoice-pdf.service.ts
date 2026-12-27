import { Prisma } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';

import {
  MODE_LABEL,
  orderCollected,
  orderDue,
  orderItemsTotal,
  orderPaymentStatus,
  orderTotal,
} from '../../payment/dues';
import { dmy } from '../../common/ist';
import { PrismaService } from '../../prisma/prisma.service';
import { readSettings, Settings } from '../../settings/settings';
import {
  LOGO_FULL_VIEWBOX,
  LOGO_MARK_PATH,
  LOGO_MARK_VIEWBOX,
  LOGO_WORD_PATH,
} from '../../common/brand-logo';

interface InvoiceItem {
  quantity: Prisma.Decimal;
  unitPrice: Prisma.Decimal;
  product: {
    productName: string;
    variantOrSize: string;
  };
}

interface InvoiceData {
  invoiceNumber: string;
  invoiceDate: Date;
  order: {
    customer: {
      customerName: string;
      phone: string | null;
      email: string | null;
      address: string | null;
      paysAfterDelivery?: boolean;
    };
    shippingCharge?: Prisma.Decimal;
    items: InvoiceItem[];
    payment: {
      mode: string;
      amount: Prisma.Decimal;
    } | null;
  };
}

/** TASK-15 WP-15E: print palette (packages/ui/theme.css) and fonts (pdfkit built-ins). */
const INK = '#1f1d1a';
const SAND_500 = '#b88a4a';
const SAND_100 = '#f3e8d3';
const LINE = '#b5b5b5'; // grey-300: row lines that still show in black and white
const REGULAR = 'Helvetica';
const BOLD = 'Helvetica-Bold';

/** TASK-19: the official logo (src/common/brand-logo.ts, a copy of packages/ui/src/brand-logo.ts). */
const MARK_VB = LOGO_MARK_VIEWBOX.split(' ').map(Number);
const FULL_VB = LOGO_FULL_VIEWBOX.split(' ').map(Number);
/** The official logo (mark + "bhini NATURALS") as SVG, for the HTML print sheets. Ink, so it prints in black and white. */
export const logoSvg = (height: number) =>
  `<svg class="logo" role="img" aria-label="Bhini Naturals" viewBox="${LOGO_FULL_VIEWBOX}" height="${height}" width="${Math.round((height * FULL_VB[2]) / FULL_VB[3])}"><path fill="${INK}" fill-rule="evenodd" d="${LOGO_MARK_PATH} ${LOGO_WORD_PATH}"/></svg>`;

/** I3: "Rs. 1,234.00" (en-IN grouping). The default PDF font has no ₹ glyph. */
export const rs = (value: number) =>
  `Rs. ${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

@Injectable()
export class InvoicePdfService {
  constructor(private readonly prisma: PrismaService) {}

  /** TASK-13 WP-D: business details from Settings first, else BUSINESS_* env. */
  async generateInvoicePdf(invoice: InvoiceData): Promise<Buffer> {
    const settings = await readSettings(this.prisma);
    return this.render(invoice, settings);
  }

  private render(invoice: InvoiceData, settings: Settings): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 50,
      });

      const chunks: Buffer[] = [];

      doc.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      doc.on('end', () => {
        resolve(Buffer.concat(chunks));
      });

      doc.on('error', (error: Error) => {
        reject(error);
      });

      const customer = invoice.order.customer;
      const items = invoice.order.items;
      const payment = invoice.order.payment;

      // TASK-15 WP-15E: same look as the app — leaf mark, bold name, sand-500 rule,
      // ink text, sand-100 table header, totals in bold. Readable in black and white.
      const left = doc.page.margins.left;
      const right = doc.page.width - doc.page.margins.right;
      const width = right - left;
      const top = doc.page.margins.top;
      const bottom = doc.page.height - doc.page.margins.bottom;

      // Header, left: mark + business name, then the business lines.
      this.drawMark(doc, left, top, 34);
      doc
        .fillColor(INK)
        .font(BOLD)
        .fontSize(20)
        .text(settings.businessName ?? 'Bhini Naturals', left + 44, top + 7, {
          width: width * 0.55,
        });

      // I3: business details only when configured — nothing invented.
      const business = [
        settings.businessAddress,
        settings.businessPhone && `Phone: ${settings.businessPhone}`,
        settings.businessEmail && `Email: ${settings.businessEmail}`,
        settings.businessGstin && `GSTIN: ${settings.businessGstin}`,
      ].filter((line): line is string => Boolean(line?.trim()));
      let y = Math.max(doc.y, top + 34) + 8;
      doc.font(REGULAR).fontSize(9);
      business.forEach((line) => {
        doc.text(line, left, y, { width: width * 0.6 });
        y = doc.y + 1;
      });
      const leftBottom = y;

      // Header, right: INVOICE, number and date.
      doc
        .font(BOLD)
        .fontSize(16)
        .text('INVOICE', left, top + 7, { width, align: 'right' });
      doc.font(REGULAR).fontSize(10);
      y = doc.y + 4;
      doc.text(`Invoice Number: ${invoice.invoiceNumber}`, left, y, {
        width,
        align: 'right',
      });
      doc.text(`Invoice Date: ${dmy(invoice.invoiceDate)}`, left, doc.y + 1, {
        width,
        align: 'right',
      });

      // 2 pt sand-500 rule under the header.
      y = Math.max(leftBottom, doc.y) + 12;
      this.rule(doc, left, right, y, 2, SAND_500);
      y += 16;

      // Customer details
      doc.fillColor(INK).font(BOLD).fontSize(11).text('Bill To', left, y);
      doc.font(REGULAR).fontSize(10);
      y = doc.y + 3;
      doc.text(customer.customerName, left, y, { width: width * 0.6 });

      if (customer.phone) {
        doc.text(`Phone: ${customer.phone}`, { width: width * 0.6 });
      }

      if (customer.email) {
        doc.text(`Email: ${customer.email}`, { width: width * 0.6 });
      }

      if (customer.address) {
        doc.text(`Address: ${customer.address}`, { width: width * 0.6 });
      }

      // Items table: sand-100 header row, grey row lines.
      y = doc.y + 18;
      doc.font(BOLD).fontSize(11).text('Order Items', left, y);
      y = doc.y + 6;

      const cols: { label: string; w: number; align: 'left' | 'right' }[] = [
        { label: '#', w: 26, align: 'left' },
        { label: 'Item', w: width - 26 - 50 - 95 - 105, align: 'left' },
        { label: 'Qty', w: 50, align: 'right' },
        { label: 'Unit price', w: 95, align: 'right' },
        { label: 'Amount', w: 105, align: 'right' },
      ];
      const pad = 6;
      const rowHeight = (cells: string[], font: string) => {
        doc.font(font).fontSize(10);
        return (
          Math.max(
            ...cells.map((c, i) =>
              doc.heightOfString(c, { width: cols[i].w - pad * 2 }),
            ),
          ) +
          pad * 2
        );
      };
      const drawRow = (cells: string[], font: string, rowY: number) => {
        let x = left;
        cells.forEach((c, i) => {
          doc
            .fillColor(INK)
            .font(font)
            .fontSize(10)
            .text(c, x + pad, rowY + pad, {
              width: cols[i].w - pad * 2,
              align: cols[i].align,
            });
          x += cols[i].w;
        });
      };
      const header = (headerY: number) => {
        const labels = cols.map((c) => c.label);
        const h = rowHeight(labels, BOLD);
        doc.rect(left, headerY, width, h).fill(SAND_100);
        drawRow(labels, BOLD, headerY);
        return headerY + h;
      };

      y = header(y);
      items.forEach((item, index) => {
        const quantity = Number(item.quantity);
        const unitPrice = Number(item.unitPrice);
        const cells = [
          `${index + 1}`,
          `${item.product.productName} - ${item.product.variantOrSize}`,
          `${quantity}`,
          rs(unitPrice),
          rs(quantity * unitPrice),
        ];
        const h = rowHeight(cells, REGULAR);
        if (y + h > bottom) {
          doc.addPage();
          y = header(doc.page.margins.top);
        }
        drawRow(cells, REGULAR, y);
        y += h;
        this.rule(doc, left, right, y, 0.75, LINE);
      });

      // I3: payment section from the one dues rule (payment/dues.ts).
      // Right-aligned block; Total and Due in bold; each line is one text call.
      const block = 230;
      if (y + 150 > bottom) {
        doc.addPage();
        y = doc.page.margins.top;
      }
      y += 14;
      const line = (text: string, font: string, size: number) => {
        doc
          .fillColor(INK)
          .font(font)
          .fontSize(size)
          .text(text, right - block, y, { width: block, align: 'right' });
        y = doc.y + 3;
      };
      line('Payment', BOLD, 11);
      // TASK-27: the bill goes out before the money comes in.
      const paid = orderPaymentStatus(invoice.order);
      const shipping = Number(invoice.order.shippingCharge ?? 0);
      if (shipping > 0) {
        line(`Items ${rs(orderItemsTotal(invoice.order))}`, REGULAR, 10);
        line(`Shipping ${rs(shipping)}`, REGULAR, 10);
      }
      line(`Total ${rs(orderTotal(invoice.order))}`, BOLD, 12);
      line(`Paid ${rs(orderCollected(invoice.order))}`, REGULAR, 10);
      line(`Balance due ${rs(orderDue(invoice.order))}`, BOLD, 11);
      line(
        paid === 'PAID'
          ? 'Paid in full'
          : customer.paysAfterDelivery
            ? 'Payment due after delivery'
            : 'Payment due',
        REGULAR,
        10,
      );
      if (payment && paid !== 'UNPAID') {
        line(
          `Paid by ${MODE_LABEL[payment.mode] ?? payment.mode}`,
          REGULAR,
          10,
        );
      }

      y += 22;
      this.rule(doc, left, right, y, 0.75, LINE);
      doc
        .fillColor(INK)
        .font(REGULAR)
        .fontSize(10)
        .text('Thank you for choosing Bhini Naturals.', left, y + 10, {
          width,
          align: 'center',
        });

      doc.end();
    });
  }

  private rule(
    doc: PDFKit.PDFDocument,
    x1: number,
    x2: number,
    y: number,
    lineWidth: number,
    color: string,
  ) {
    doc.save();
    doc.moveTo(x1, y).lineTo(x2, y).lineWidth(lineWidth).strokeColor(color);
    doc.stroke();
    doc.restore();
  }

  /** TASK-19: the official Bhini mark in ink, `size` pt high with its top-left at (x, y). */
  private drawMark(
    doc: PDFKit.PDFDocument,
    x: number,
    y: number,
    size: number,
  ) {
    const s = size / MARK_VB[3];
    doc.save();
    doc.translate(x - MARK_VB[0] * s, y - MARK_VB[1] * s);
    doc.scale(s);
    doc.path(LOGO_MARK_PATH).fill(INK, 'even-odd');
    doc.restore();
  }
}
