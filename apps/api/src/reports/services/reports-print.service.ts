import { Injectable, NotFoundException } from '@nestjs/common';

import { dayDmy, dmy, dmyText } from '../../common/ist';
import { marketProductTotals } from '../../farmer-market/product-totals';
import { logoSvg } from '../../invoice/services/invoice-pdf.service';
import type { dailySummary } from '../owner-reports';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportsRepository } from '../repositories/reports.repository';

/** What the sheets print for the stored codes. */
const WORDS: Record<string, string> = {
  PRE_ORDER: 'Pre-order',
  WALK_IN: 'Walk-in',
  OPEN: 'Open',
  COMPLETED: 'Handed over',
  CANCELLED: 'Cancelled',
  DRAFT: 'Planning',
  LOCKED: 'Market is on',
  CLOSED: 'Closed',
};

@Injectable()
export class ReportsPrintService {
  constructor(
    private readonly reportsRepository: ReportsRepository,
    private readonly prisma: PrismaService,
  ) {}

  /** TASK-13 WP-B: the product totals of one market day (404 when missing). */
  async productTotals(marketDayId: string) {
    const day = await this.prisma.marketDay.findUnique({
      where: { id: marketDayId },
      select: { id: true },
    });
    if (!day) throw new NotFoundException('Market day not found');
    return marketProductTotals(this.prisma, marketDayId);
  }

  /** TASK-13 WP-B: "Totals by product" — pre-ordered / sent / extra / short. */
  private async totalsByProduct(marketDayId: string): Promise<string> {
    const t = await marketProductTotals(this.prisma, marketDayId);
    const rows = t.rows
      .map(
        (r) =>
          `<tr><td>${this.escape(r.productName)}</td><td>${this.escape(r.variantOrSize)}</td><td>${r.preOrdered}</td><td>${r.sent}</td><td>${r.extra}</td><td>${r.short}</td></tr>`,
      )
      .join('');
    return `<h3>Totals by product</h3>
        <table class="totals-by-product">
          <thead><tr><th>Product</th><th>Variant / Size</th><th>Pre-ordered</th><th>Sent</th><th>Extra</th><th>Short</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="6">No pre-orders or stock sent</td></tr>'}</tbody>
          <tfoot><tr><th colspan="2">Total</th><th>${t.totals.preOrdered}</th><th>${t.totals.sent}</th><th>${t.totals.extra}</th><th>${t.totals.short}</th></tr></tfoot>
        </table>`;
  }

  async generateMarketDayPrint(marketDayId: string): Promise<string> {
    const marketDay =
      await this.reportsRepository.getMarketDayPrintData(marketDayId);

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    const orderRows = marketDay.orders
      .flatMap((order) =>
        order.items.map(
          (item) => `
          <tr>
            <td>${this.escape(order.customerName ?? '-')}</td>
            <td>${this.escape(order.customerPhone ?? '-')}</td>
            <td>${this.escape(item.product.productName)}</td>
            <td>${this.escape(item.product.variantOrSize)}</td>
            <td>${item.quantity.toString()}</td>
            <td>${this.escape(WORDS[order.orderType])}</td>
            <td>${this.escape(order.orderType === 'WALK_IN' ? 'Sold' : WORDS[order.status])}</td>
          </tr>
        `,
        ),
      )
      .join('');

    const stockRows = marketDay.marketStocks
      .map(
        (stock) => `
          <tr>
            <td>${this.escape(stock.product.productName)}</td>
            <td>${this.escape(stock.product.variantOrSize)}</td>
            <td>${this.escape(stock.batch.batchNumber)}</td>
            <td>${dmy(stock.batch.expiryDate)}</td>
            <td>${stock.quantitySent.toString()}</td>
          </tr>
        `,
      )
      .join('');

    const totals = await this.totalsByProduct(marketDayId);

    return this.buildHtml(
      `Market Day Sheet - ${dmy(marketDay.marketDate)}`,
      `
        ${this.brand()}
        <h2>Market Day Sheet</h2>

        <div class="meta">
          <p><strong>Market Date:</strong>
            ${dmy(marketDay.marketDate)}
          </p>
          <p><strong>Status:</strong>
            ${this.escape(WORDS[marketDay.status])}
          </p>
        </div>

        <h3>Pre-Orders / Market Orders</h3>

        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Phone</th>
              <th>Product</th>
              <th>Variant / Size</th>
              <th>Quantity</th>
              <th>Order Type</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${orderRows || '<tr><td colspan="7">No orders found</td></tr>'}
          </tbody>
        </table>

        ${totals}

        <h3>Extra Stock / Market Stock</h3>

        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Variant / Size</th>
              <th>Batch</th>
              <th>Expiry</th>
              <th>Quantity Sent</th>
            </tr>
          </thead>
          <tbody>
            ${
              stockRows || '<tr><td colspan="5">No market stock found</td></tr>'
            }
          </tbody>
        </table>
      `,
    );
  }

  async generatePackingPrint(marketDayId: string): Promise<string> {
    const marketDay =
      await this.reportsRepository.getMarketDayPrintData(marketDayId);

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    const rows = marketDay.marketStocks
      .map(
        (stock) => `
          <tr>
            <td>${this.escape(stock.product.productName)}</td>
            <td>${this.escape(stock.product.variantOrSize)}</td>
            <td>${this.escape(stock.batch.batchNumber)}</td>
            <td>${dmy(stock.batch.expiryDate)}</td>
            <td>${stock.quantitySent.toString()}</td>
            <td class="check"></td>
            <td class="check"></td>
          </tr>
        `,
      )
      .join('');

    const totals = await this.totalsByProduct(marketDayId);

    return this.buildHtml(
      `Packing Checking Sheet - ${dmy(marketDay.marketDate)}`,
      `
        ${this.brand()}
        <h2>Packing / Checking Sheet</h2>

        <div class="meta">
          <p><strong>Market Date:</strong>
            ${dmy(marketDay.marketDate)}
          </p>
          <p><strong>Status:</strong>
            ${this.escape(WORDS[marketDay.status])}
          </p>
        </div>

        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Variant / Size</th>
              <th>Batch</th>
              <th>Expiry</th>
              <th>Quantity</th>
              <th>Packed ✓</th>
              <th>Checked ✓</th>
            </tr>
          </thead>

          <tbody>
            ${rows || '<tr><td colspan="7">No market stock found</td></tr>'}
          </tbody>
        </table>

        ${totals}

        <div class="signatures">
          <div>Prepared By: ____________________</div>
          <div>Checked By: ____________________</div>
        </div>
      `,
    );
  }

  /** TASK-13 WP-C: Daily Business Summary print view (operational, no accounting). */
  dailySummaryHtml(s: Awaited<ReturnType<typeof dailySummary>>): string {
    const tr = (cells: (string | number)[], th = false) =>
      `<tr>${cells.map((c) => (th ? `<th>${this.escape(c)}</th>` : `<td>${this.escape(c)}</td>`)).join('')}</tr>`;
    const created = (['DIRECT', 'WEBSITE'] as const)
      .map((t) => tr([t, s.orders.created[t].count, s.orders.created[t].value]))
      .join('');
    const modes = Object.entries(s.collected.byMode)
      .map(([m, v]) => tr([m, v.orders, v.market]))
      .join('');
    const markets = s.markets
      .map((m) =>
        tr([
          m.venue,
          m.soldUnits,
          m.soldValue,
          m.pendingCreated,
          m.pendingNow,
          m.gift,
          m.sample,
          m.damage,
          m.returned,
          m.unaccountedLines,
        ]),
      )
      .join('');
    return this.buildHtml(
      `Daily Business Summary - ${dmyText(s.date)}`,
      `
        ${this.brand()}
        <h2>Daily Business Summary — ${this.escape(dmyText(s.date))}</h2>
        <h3>Orders created</h3>
        <table><thead>${tr(['Source', 'Orders', 'Order value'], true)}</thead><tbody>${created}</tbody></table>
        <h3>Fulfilment</h3>
        <table><tbody>
          ${tr(['Packed (orders / units)', `${s.orders.packed.count} / ${s.orders.packed.units}`])}
          ${tr(['Dispatched', s.orders.dispatched])}
          ${tr(['Delivered', s.orders.delivered])}
          ${tr(['Cancelled', s.orders.cancelled])}
        </tbody></table>
        <h3>Money collected</h3>
        <table><thead>${tr(['Mode', 'Orders', 'Market'], true)}</thead><tbody>${modes}
          ${tr(['Total', s.collected.ordersTotal, s.collected.marketTotal])}</tbody></table>
        <p>${this.escape(s.collected.note)}</p>
        <h3>Market days</h3>
        <table><thead>${tr(['Venue', 'Sold units', 'Sold value', 'Pending created', 'Pending now', 'Gift', 'Sample', 'Damage', 'Returned', 'Unaccounted lines'], true)}</thead>
          <tbody>${markets || '<tr><td colspan="10">No market day on this date</td></tr>'}</tbody></table>
        <h3>Stock</h3>
        <table><tbody>
          ${tr(['Packed into stock (units)', s.stock.packedIntoStock])}
          ${tr(['Out for orders (units)', s.stock.outForOrders])}
          ${tr(['Damage / gift / sample (units)', `${s.stock.damage} / ${s.stock.gift} / ${s.stock.sample}`])}
        </tbody></table>
        <h3>Open dues (as of now)</h3>
        <p>${this.escape(s.openDuesNow)}</p>
      `,
    );
  }

  /** TASK-19: the print header is the official logo in ink (readable in black and white). */
  /**
   * TASK-27: A4 packing list. One page per car: the order crate (totals to put in), then every
   * pickup point with its customers and what each one gets.
   */
  async generateCarPacking(marketDayId: string): Promise<string> {
    const day = await this.prisma.marketDay.findUnique({
      where: { id: marketDayId },
      include: {
        routes: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
        pickupPoints: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
        orders: {
          where: { orderType: 'PRE_ORDER', status: { not: 'CANCELLED' } },
          include: { items: { include: { product: true } } },
          orderBy: { customerName: 'asc' },
        },
      },
    });
    if (!day) throw new NotFoundException('Market day not found');
    const name = (p: { productName: string; variantOrSize: string }) =>
      this.escape(`${p.productName} ${p.variantOrSize}`.trim());
    const pages = day.routes.map((route) => {
      const orders = day.orders.filter((o) => o.routeId === route.id);
      const totals = new Map<string, number>();
      for (const o of orders)
        for (const i of o.items)
          totals.set(
            name(i.product),
            (totals.get(name(i.product)) ?? 0) + Number(i.quantity),
          );
      const crate = [...totals]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(
          ([label, q]) =>
            `<tr><td>${label}</td><td>${q}</td><td class="check"></td></tr>`,
        )
        .join('');
      const stops = day.pickupPoints
        .filter((p) => p.routeId === route.id)
        .map((p) => {
          const rows = orders
            .filter((o) => o.pickupPointId === p.id)
            .map(
              (o) =>
                `<tr><td>${this.escape(o.customerName ?? '-')}<br>${this.escape(o.customerPhone ?? '')}</td><td>${o.items
                  .map((i) => `${Number(i.quantity)} × ${name(i.product)}`)
                  .join('<br>')}</td><td class="check"></td></tr>`,
            )
            .join('');
          return `<h3>${this.escape(p.name)}${p.pickupTime ? `, ${this.escape(p.pickupTime)}` : ''}</h3>
          <table><thead><tr><th>Customer</th><th>Items</th><th>Packed</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="3">No pre-orders here</td></tr>'}</tbody></table>`;
        })
        .join('');
      return `<section class="car">${this.brand()}
        <h2>Packing list: ${this.escape(route.name)}</h2>
        <div class="meta"><p>${dayDmy(day.marketDate)}</p>
        <p>${orders.length} pre-order${orders.length === 1 ? '' : 's'}</p></div>
        <h3>Order crate</h3>
        <table><thead><tr><th>Product</th><th>Quantity</th><th>In crate</th></tr></thead>
        <tbody>${crate || '<tr><td colspan="3">Nothing to pack</td></tr>'}</tbody></table>
        ${stops}</section>`;
    });
    return this.buildHtml(
      'Packing list',
      `<style>.car + .car { page-break-before: always; }</style>${pages.join('')}`,
    );
  }

  private brand(): string {
    return `<h1 class="brand">${logoSvg(44)}</h1>`;
  }

  /**
   * TASK-15 WP-15E: same look as the app, palette only (packages/ui/theme.css).
   * Ink text; section headings with a 2 px sand-500 rule; table headers on sand-100
   * (the only fill); no patterns. Readable printed in black and white.
   */
  private buildHtml(title: string, body: string): string {
    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8" />
          <title>${this.escape(title)}</title>

          <style>
            body {
              font-family: "Helvetica Neue", Arial, sans-serif;
              font-size: 13px;
              line-height: 1.4;
              margin: 30px;
              color: #1f1d1a;
              background: #ffffff;
            }

            h1,
            h2 {
              font-family: "Bricolage Grotesque", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
              font-weight: 800;
              letter-spacing: -0.01em;
            }

            .brand {
              display: flex;
              align-items: center;
              gap: 10px;
              font-size: 24px;
              margin: 0 0 6px;
            }

            .brand .logo {
              width: auto;
              height: 44px;
              flex: none;
            }

            h2 {
              font-size: 18px;
              margin: 0 0 12px;
            }

            h3 {
              font-size: 15px;
              margin: 28px 0 0;
              padding-bottom: 4px;
              border-bottom: 2px solid #b88a4a;
            }

            .meta {
              margin-bottom: 20px;
            }

            .meta p {
              margin: 2px 0;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 10px;
            }

            th,
            td {
              border: 1px solid #b5b5b5;
              padding: 6px 8px;
              text-align: left;
              vertical-align: top;
            }

            th {
              font-weight: bold;
            }

            thead th {
              background: #f3e8d3;
              border-color: #b5b5b5;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }

            tfoot th {
              border-top: 2px solid #1f1d1a;
            }

            .check {
              width: 70px;
              height: 25px;
              border-color: #1f1d1a;
            }

            .signatures {
              display: flex;
              justify-content: space-between;
              margin-top: 50px;
            }

            @media print {
              body {
                margin: 15mm;
              }

              table {
                page-break-inside: auto;
              }

              thead {
                display: table-header-group;
              }

              tr {
                page-break-inside: avoid;
              }

              h3 {
                page-break-after: avoid;
              }
            }
          </style>
        </head>

        <body>
          ${body}
        </body>
      </html>
    `;
  }

  private escape(value: unknown): string {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  async generateDayClosePrint(marketDayId: string): Promise<string> {
    const marketDay =
      await this.reportsRepository.getDayCloseReport(marketDayId);

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    let stockSent = 0;
    let sold = 0;
    let pending = 0;

    for (const stock of marketDay.marketStocks) {
      stockSent += Number(stock.quantitySent);
    }

    for (const order of marketDay.orders) {
      for (const sale of order.sales) {
        sold += Number(sale.quantity);

        if (sale.paymentStatus === 'PENDING') {
          pending += Number(sale.pendingAmount);
        }
      }
    }

    const mismatch = stockSent - sold;

    const summaryRows = `
    <tr>
      <td>Stock Sent</td>
      <td>${stockSent}</td>
    </tr>
    <tr>
      <td>Sold</td>
      <td>${sold}</td>
    </tr>
    <tr>
      <td>Pending Payment</td>
      <td>${pending}</td>
    </tr>
    <tr>
      <td>Remaining / Mismatch</td>
      <td>${mismatch}</td>
    </tr>
  `;

    const stockRows = marketDay.marketStocks
      .map(
        (stock) => `
        <tr>
          <td>${this.escape(stock.product.productName)}</td>
          <td>${this.escape(stock.product.variantOrSize)}</td>
          <td>${this.escape(stock.batch.batchNumber)}</td>
          <td>${stock.quantitySent.toString()}</td>
        </tr>
      `,
      )
      .join('');

    const totals = await this.totalsByProduct(marketDayId);

    return this.buildHtml(
      `Day Close Summary - ${dmy(marketDay.marketDate)}`,
      `
      ${this.brand()}
      <h2>Day-Close Summary</h2>

      <div class="meta">
        <p>
          <strong>Market Date:</strong>
          ${dmy(marketDay.marketDate)}
        </p>

        <p>
          <strong>Status:</strong>
          ${this.escape(WORDS[marketDay.status])}
        </p>
      </div>

      <h3>Reconciliation Summary</h3>

      <table>
        <thead>
          <tr>
            <th>Metric</th>
            <th>Quantity / Amount</th>
          </tr>
        </thead>

        <tbody>
          ${summaryRows}
        </tbody>
      </table>

      ${totals}

      <h3>Market Stock Sent</h3>

      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Variant / Size</th>
            <th>Batch</th>
            <th>Quantity Sent</th>
          </tr>
        </thead>

        <tbody>
          ${stockRows || '<tr><td colspan="4">No market stock found</td></tr>'}
        </tbody>
      </table>

      <div class="signatures">
        <div>
          Prepared By: ____________________
        </div>

        <div>
          Checked By: ____________________
        </div>
      </div>
    `,
    );
  }
}
