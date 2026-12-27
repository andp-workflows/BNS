import {
  Controller,
  NotFoundException,
  Get,
  Param,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../../auth/decorators/roles.decorator';
import { ACTIVITY_TYPES } from '../activity-summary';
import { ActivitySummaryQueryDto } from '../dto/activity-summary-query.dto';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReportsService } from '../services/reports.service';
import { ReportsRepository } from '../repositories/reports.repository';
import { ReportsExportService } from '../services/reports-export.service';
import { ReportsPrintService } from '../services/reports-print.service';
import { createCsv } from '../utils/csv.util';
import { DailySummaryQueryDto } from '../dto/owner-reports.dto';
import {
  customerHistory,
  dailySummary,
  ordersAllSources,
  salesByProduct,
  stockAttention,
} from '../owner-reports';
import { PrismaService } from '../../prisma/prisma.service';
import { readSettings } from '../../settings/settings';
import { OrderFiltersDto } from '../../orders/dto/list-orders.dto';
import {
  DateRangeQueryDto,
  DispatchExportQueryDto,
} from '../../common/date-range.dto';
import {
  orderCollected,
  orderDue,
  orderPaymentStatus,
  orderTotal,
} from '../../payment/dues';

@ApiTags('Reports')
// TASK-11 D2 (BRD 10.13): reports and exports are Owner only; the three print
// sheets below are re-opened to Staff (market prep and packing are Staff work).
@Roles(UserRole.ADMIN)
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly reportsExportService: ReportsExportService,
    private readonly reportsPrintService: ReportsPrintService,
    private readonly reportsRepository: ReportsRepository,
    private readonly prisma: PrismaService,
  ) {}

  private csvFile(name: string, headers: string[], rows: object[]) {
    return new StreamableFile(
      Buffer.from(
        createCsv(headers, rows as Record<string, unknown>[]),
        'utf-8',
      ),
      { type: 'text/csv', disposition: `attachment; filename="${name}"` },
    );
  }

  // ---------------- TASK-13 WP-C: BRD §15 Owner reports (Owner only, class rule)

  /** Low-stock threshold per batch (D48), from Settings (default 10). */
  protected async lowStockThreshold(): Promise<number> {
    return (await readSettings(this.prisma)).lowStockThreshold;
  }

  @Get('daily-summary')
  @ApiOperation({
    summary:
      'Daily Business Summary for one IST day: orders, packing, dispatch, money collected by mode, market days, stock, open dues now',
  })
  getDailySummary(@Query() q: DailySummaryQueryDto) {
    return dailySummary(this.prisma, q.date);
  }

  @Get('export/daily-summary/csv')
  @ApiOperation({
    summary: 'Daily Business Summary as CSV (Section, Item, Value)',
  })
  async exportDailySummaryCsv(@Query() q: DailySummaryQueryDto) {
    const s = await dailySummary(this.prisma, q.date);
    const rows: { Section: string; Item: string; Value: string | number }[] =
      [];
    const add = (Section: string, Item: string, Value: string | number) =>
      rows.push({ Section, Item, Value });
    for (const t of ['DIRECT', 'WEBSITE'] as const) {
      add('Orders created', `${t} count`, s.orders.created[t].count);
      add('Orders created', `${t} value`, s.orders.created[t].value);
    }
    add('Orders', 'Packed (orders)', s.orders.packed.count);
    add('Orders', 'Packed (units)', s.orders.packed.units);
    add('Orders', 'Dispatched', s.orders.dispatched);
    add('Orders', 'Delivered', s.orders.delivered);
    add('Orders', 'Cancelled', s.orders.cancelled);
    for (const [mode, v] of Object.entries(s.collected.byMode)) {
      add('Collected', `${mode} orders`, v.orders);
      add('Collected', `${mode} market`, v.market);
    }
    add('Collected', 'Orders total', s.collected.ordersTotal);
    add('Collected', 'Market total', s.collected.marketTotal);
    for (const m of s.markets) {
      const k = `Market ${m.venue}`;
      add(k, 'Sold units', m.soldUnits);
      add(k, 'Pending created', m.pendingCreated);
      add(k, 'Pending now', m.pendingNow);
      add(k, 'Gift', m.gift);
      add(k, 'Sample', m.sample);
      add(k, 'Damage', m.damage);
      add(k, 'Returned', m.returned);
      add(k, 'Unaccounted lines', m.unaccountedLines);
      add(k, 'Sold value (stored prices)', m.soldValue);
    }
    add('Stock', 'Packed into stock', s.stock.packedIntoStock);
    add('Stock', 'Out for orders', s.stock.outForOrders);
    add('Stock', 'Damage', s.stock.damage);
    add('Stock', 'Gift', s.stock.gift);
    add('Stock', 'Sample', s.stock.sample);
    add('Dues', 'Open dues (as of now)', s.openDuesNow);
    return this.csvFile(
      `daily-summary-${q.date}.csv`,
      ['Section', 'Item', 'Value'],
      rows,
    );
  }

  @Get('print/daily-summary')
  @ApiOperation({ summary: 'Daily Business Summary print view (Owner)' })
  async printDailySummary(@Query() q: DailySummaryQueryDto) {
    const s = await dailySummary(this.prisma, q.date);
    return new StreamableFile(
      Buffer.from(this.reportsPrintService.dailySummaryHtml(s), 'utf-8'),
      { type: 'text/html' },
    );
  }

  @Get('stock-attention')
  @ApiOperation({
    summary:
      'Stock attention: expired batches with stock, expiring within 30 days, low stock (≤ threshold), out of stock on active products',
  })
  async getStockAttention() {
    return stockAttention(this.prisma, await this.lowStockThreshold());
  }

  @Get('export/stock-attention/csv')
  @ApiOperation({ summary: 'Stock attention as CSV' })
  async exportStockAttentionCsv() {
    const s = await stockAttention(this.prisma, await this.lowStockThreshold());
    const day = (d: Date) => d.toISOString().slice(0, 10);
    const rows = [
      ...s.expired.map((b) => ({
        Attention: 'Expired',
        Product: b.product,
        Batch: b.batchNumber,
        Expiry: day(b.expiryDate),
        Quantity: b.currentQuantity,
      })),
      ...s.expiringSoon.map((b) => ({
        Attention: `Expiring within ${s.expiringSoonDays} days`,
        Product: b.product,
        Batch: b.batchNumber,
        Expiry: day(b.expiryDate),
        Quantity: b.currentQuantity,
      })),
      ...s.low.map((b) => ({
        Attention: `Low (≤ ${s.lowThreshold})`,
        Product: b.product,
        Batch: b.batchNumber,
        Expiry: day(b.expiryDate),
        Quantity: b.currentQuantity,
      })),
      ...s.outOfStock.map((p) => ({
        Attention: 'Out of stock',
        Product: p.product,
        Batch: '',
        Expiry: '',
        Quantity: 0,
      })),
    ];
    return this.csvFile(
      'stock-attention.csv',
      ['Attention', 'Product', 'Batch', 'Expiry', 'Quantity'],
      rows,
    );
  }

  @Get('sales-by-product')
  @ApiOperation({
    summary:
      'Sales by product: units by source (orders from packing, market sold), gift/sample units, order value (orders only, D24)',
  })
  getSalesByProduct(@Query() q: DateRangeQueryDto) {
    return salesByProduct(this.prisma, q.from, q.to);
  }

  @Get('export/sales-by-product/csv')
  @ApiOperation({ summary: 'Sales by product as CSV' })
  async exportSalesByProductCsv(@Query() q: DateRangeQueryDto) {
    const s = await salesByProduct(this.prisma, q.from, q.to);
    return this.csvFile(
      'sales-by-product.csv',
      [
        'SKU',
        'Product',
        'Direct',
        'Website',
        'Market',
        'Market Pending',
        'Total Units',
        'Gift',
        'Sample',
        'Order Value',
        'Market Value',
      ],
      s.rows.map((r) => ({
        SKU: r.sku,
        Product: r.product,
        Direct: r.direct,
        Website: r.website,
        Market: r.market,
        'Market Pending': r.marketPending,
        'Total Units': r.totalUnits,
        Gift: r.gift,
        Sample: r.sample,
        'Order Value': r.orderValue,
        'Market Value': r.marketValue,
      })),
    );
  }

  @Get('customer-history')
  @ApiOperation({
    summary:
      'Customer order history: orders (count, value), collected, due (dues rule), market purchases and pending market due, gifts, samples, last activity',
  })
  getCustomerHistory(@Query() q: DateRangeQueryDto) {
    return customerHistory(this.prisma, q.from, q.to);
  }

  @Get('export/customer-history/csv')
  @ApiOperation({
    summary: 'Customer order history as CSV (Owner only; includes phone)',
  })
  async exportCustomerHistoryCsv(@Query() q: DateRangeQueryDto) {
    const s = await customerHistory(this.prisma, q.from, q.to);
    return this.csvFile(
      'customer-history.csv',
      [
        'Customer',
        'Phone',
        'Orders',
        'Order Value',
        'Collected',
        'Due',
        'Market Units',
        'Market Due',
        'Gifts',
        'Samples',
        'Last Activity',
        'Market Value',
      ],
      s.rows.map((r) => ({
        Customer: r.customerName,
        Phone: r.phone ?? '',
        Orders: r.orders,
        'Order Value': r.orderValue,
        Collected: r.collected,
        Due: r.due,
        'Market Units': r.marketUnits,
        'Market Due': r.marketDue,
        Gifts: r.gifts,
        Samples: r.samples,
        'Last Activity': r.lastActivity ? r.lastActivity.toISOString() : '',
        'Market Value': r.marketValue,
      })),
    );
  }

  @Get('export/orders-all-sources/csv')
  @ApiOperation({
    summary:
      'Orders from all sources as CSV: DIRECT, WEBSITE and farmers market PRE_ORDER lines, with a Source column',
  })
  async exportOrdersAllSourcesCsv() {
    const rows = await ordersAllSources(this.prisma);
    return this.csvFile(
      'orders-all-sources.csv',
      [
        'Source',
        'Order ID',
        'Date',
        'Market Venue',
        'Customer',
        'Phone',
        'Product',
        'Variant / Size',
        'Quantity',
        'Status',
      ],
      rows,
    );
  }

  @Get('products')
  @ApiOperation({
    summary: 'Get product report',
  })
  getProductReport() {
    return this.reportsService.getProductReport();
  }

  @Get('stock')
  @ApiOperation({
    summary: 'Get batch and current stock report',
  })
  getBatchStockReport() {
    return this.reportsService.getBatchStockReport();
  }

  @Get('inventory-movements')
  @ApiOperation({
    summary: 'Get inventory movement report',
  })
  getInventoryMovementReport() {
    return this.reportsService.getInventoryMovementReport();
  }

  @Get('orders')
  @ApiOperation({
    summary: 'Get order report',
  })
  getOrderReport() {
    return this.reportsService.getOrderReport();
  }

  @Get('payments')
  @ApiOperation({
    summary: 'Get payment report',
  })
  getPaymentReport() {
    return this.reportsService.getPaymentReport();
  }

  @Get('pending-payments')
  @ApiOperation({
    summary: 'Get pending payment report',
  })
  getPendingPaymentReport() {
    return this.reportsService.getPendingPaymentReport();
  }

  @Get('invoices')
  @ApiOperation({
    summary: 'Get invoice report',
  })
  getInvoiceReport() {
    return this.reportsService.getInvoiceReport();
  }

  @Get('sales')
  @ApiOperation({ summary: 'Get sales report' })
  getSalesReport() {
    return this.reportsService.getSalesReport();
  }

  @Get('farmer-market')
  @ApiOperation({ summary: 'Get farmer market report' })
  getFarmerMarketReport() {
    return this.reportsService.getFarmerMarketReport();
  }

  @Get('special-stock-movements')
  @ApiOperation({
    summary: 'Get gift, sample, damaged and returned stock movement report',
  })
  getSpecialStockMovementReport() {
    return this.reportsService.getSpecialStockMovementReport();
  }

  @Get('employee-activity')
  @ApiOperation({
    summary: 'Get employee operational activity report',
  })
  getEmployeeActivityReport() {
    return this.reportsService.getEmployeeActivityReport();
  }

  @Get('website-orders')
  @ApiOperation({ summary: 'Get website orders report' })
  getWebsiteOrdersReport() {
    return this.reportsService.getWebsiteOrdersReport();
  }

  @Get('incentive-summary')
  @ApiOperation({
    summary:
      'Employee activity summary. No params: the legacy per-employee stock-movement totals (unchanged). With groupBy/from/to/userId/productId/batchId: counts per activity type (Owner only); no money, no incentive value.',
  })
  getIncentiveActivityReport(@Query() q: ActivitySummaryQueryDto) {
    if (!Object.values(q).some((v) => v !== undefined)) {
      return this.reportsService.getIncentiveActivityReport();
    }
    return this.reportsService.getActivitySummary(q);
  }

  @Get('export/incentive-summary/csv')
  @ApiOperation({
    summary: 'Activity summary as CSV (same filters; Owner only)',
  })
  async exportActivitySummaryCsv(@Query() q: ActivitySummaryQueryDto) {
    const s = await this.reportsService.getActivitySummary(q);
    const headers = [
      'Group By',
      'Group',
      ...ACTIVITY_TYPES,
      'Total',
      'Units Packed',
      'Stock Qty',
      'Order Units Packed',
    ];
    const csv = createCsv(
      headers,
      s.rows.map((r) => ({
        'Group By': s.groupBy,
        Group: r.label,
        ...r.counts,
        Total: r.total,
        'Units Packed': r.unitsPacked,
        'Stock Qty': r.stockQty,
        'Order Units Packed': r.orderUnits,
      })),
    );
    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: `attachment; filename="activity-summary-${s.groupBy}.csv"`,
    });
  }

  @Get('export/special-stock-movements/csv')
  @ApiOperation({
    summary:
      'Gift / sample / damage / return movements as CSV (with Counts Against Lot)',
  })
  async exportSpecialStockMovementsCsv() {
    const rows = await this.reportsService.getSpecialStockMovementReport();
    const csv = createCsv(
      [
        'Date',
        'Type',
        'Product',
        'Variant / Size',
        'Batch',
        'Quantity',
        'Market Day',
        'Counts Against Lot',
        'Note',
      ],
      rows.map((m) => ({
        Date: m.createdAt.toISOString(),
        Type: m.movementType,
        Product: m.product.productName,
        'Variant / Size': m.product.variantOrSize,
        Batch: m.batch.batchNumber,
        Quantity: Number(m.quantity),
        'Market Day': m.marketDayId ?? '',
        'Counts Against Lot': m.countsAgainstLot ? 'Yes' : 'No',
        Note: m.note ?? '',
      })),
    );
    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="special-stock-movements.csv"',
    });
  }

  @Get('export/employee-activity/csv')
  @ApiOperation({
    summary:
      'Employee activity rows (stock movements with user) as CSV; the summary CSV is export/incentive-summary/csv',
  })
  async exportEmployeeActivityCsv() {
    const rows = await this.reportsService.getEmployeeActivityReport();
    const csv = createCsv(
      [
        'Date',
        'Employee',
        'Role',
        'Type',
        'Product',
        'Variant / Size',
        'Batch',
        'Quantity',
        'Market Day',
        'Note',
      ],
      rows.map((m) => ({
        Date: m.createdAt.toISOString(),
        Employee: m.user.fullName,
        Role: m.user.role === 'ADMIN' ? 'Owner' : 'Staff',
        Type: m.movementType,
        Product: m.product.productName,
        'Variant / Size': m.product.variantOrSize,
        Batch: m.batch.batchNumber,
        Quantity: Number(m.quantity),
        'Market Day': m.marketDayId ?? '',
        Note: m.note ?? '',
      })),
    );
    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="employee-activity.csv"',
    });
  }

  @Get('export/market-day/:marketDayId/product-totals/csv')
  @ApiOperation({
    summary:
      'Market preparation by product as CSV: pre-ordered, sent, extra, short (TASK-13 WP-B, Owner only)',
  })
  async exportMarketDayProductTotalsCsv(
    @Param('marketDayId') marketDayId: string,
  ) {
    const t = await this.reportsPrintService.productTotals(marketDayId);
    const headers = [
      'Product',
      'Variant / Size',
      'Pre-ordered',
      'Sent',
      'Extra',
      'Short',
    ];
    const csv = createCsv(headers, [
      ...t.rows.map((r) => ({
        Product: r.productName,
        'Variant / Size': r.variantOrSize,
        'Pre-ordered': r.preOrdered,
        Sent: r.sent,
        Extra: r.extra,
        Short: r.short,
      })),
      {
        Product: 'Total',
        'Variant / Size': '',
        'Pre-ordered': t.totals.preOrdered,
        Sent: t.totals.sent,
        Extra: t.totals.extra,
        Short: t.totals.short,
      },
    ]);
    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: `attachment; filename="market-day-product-totals.csv"`,
    });
  }

  @Get('export/market-day/:marketDayId/csv')
  @ApiOperation({
    summary:
      'Market day sheet as CSV: customer-wise order lines + product-wise totals (same data as print/market-day)',
  })
  async exportMarketDayCsv(@Param('marketDayId') marketDayId: string) {
    const day = await this.reportsRepository.getMarketDayPrintData(marketDayId);
    if (!day) throw new NotFoundException('Market day not found');
    const totals = new Map<
      string,
      { product: string; variant: string; ordered: number; sent: number }
    >();
    const total = (p: {
      id: string;
      productName: string;
      variantOrSize: string;
    }) => {
      const t = totals.get(p.id) ?? {
        product: p.productName,
        variant: p.variantOrSize,
        ordered: 0,
        sent: 0,
      };
      totals.set(p.id, t);
      return t;
    };
    const lines: Record<string, unknown>[] = [];
    for (const o of day.orders) {
      for (const i of o.items) {
        total(i.product).ordered += Number(i.quantity);
        lines.push({
          Section: 'Customer',
          Customer: o.customerName ?? '',
          Phone: o.customerPhone ?? '',
          Product: i.product.productName,
          'Variant / Size': i.product.variantOrSize,
          Quantity: Number(i.quantity),
          'Order Type': o.orderType,
          Status: o.status,
          Sent: '',
        });
      }
    }
    for (const s of day.marketStocks)
      total(s.product).sent += Number(s.quantitySent);
    for (const t of totals.values()) {
      lines.push({
        Section: 'Product total',
        Customer: '',
        Phone: '',
        Product: t.product,
        'Variant / Size': t.variant,
        Quantity: t.ordered,
        'Order Type': '',
        Status: '',
        Sent: t.sent,
      });
    }
    const csv = createCsv(
      [
        'Section',
        'Customer',
        'Phone',
        'Product',
        'Variant / Size',
        'Quantity',
        'Order Type',
        'Status',
        'Sent',
      ],
      lines,
    );
    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: `attachment; filename="market-day-${day.marketDate.toISOString().slice(0, 10)}.csv"`,
    });
  }

  @Get('export/products/csv')
  @ApiOperation({ summary: 'Export product report as CSV' })
  async exportProductsCsv() {
    const csv = await this.reportsExportService.exportProductsCsv();

    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="products-report.csv"',
    });
  }

  @Get('export/day-close/:marketDayId/csv')
  @ApiOperation({
    summary:
      'Export the day-close reconciliation (per product batch) as CSV; remaining ≠ 0 is flagged unaccounted',
  })
  async exportDayCloseCsv(@Param('marketDayId') marketDayId: string) {
    const report = await this.reportsService.getDayCloseReport(marketDayId);
    const headers = [
      'Product',
      'Variant / Size',
      'Batch Number',
      'Sent',
      'Sold',
      'Sold On Pending Payment',
      'Gift',
      'Sample',
      'Damage',
      'Returned',
      'Remaining',
      'Status',
    ];
    const rows = report.lines.map((l) => ({
      Product: l.productName,
      'Variant / Size': l.variantOrSize,
      'Batch Number': l.batchNumber,
      Sent: l.sent,
      Sold: l.sold,
      'Sold On Pending Payment': l.pending,
      Gift: l.gift,
      Sample: l.sample,
      Damage: l.damage,
      Returned: l.returned,
      Remaining: l.remaining,
      Status: l.unaccounted ? 'UNACCOUNTED' : 'OK',
    }));
    const csv = createCsv(headers, rows);
    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: `attachment; filename="day-close-${marketDayId}.csv"`,
    });
  }

  @Get('export/stock/csv')
  @ApiOperation({ summary: 'Export stock report as CSV' })
  async exportStockCsv() {
    const csv = await this.reportsExportService.exportStockCsv();

    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="stock-report.csv"',
    });
  }

  @Get('export/inventory-movements/csv')
  @ApiOperation({
    summary: 'Export inventory movement report as CSV',
  })
  async exportInventoryMovementsCsv() {
    const csv = await this.reportsExportService.exportInventoryMovementsCsv();

    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="inventory-movements-report.csv"',
    });
  }

  @Get('export/invoices/csv')
  @ApiOperation({
    summary: 'Export invoices as CSV (?from=&to= on invoice date)',
  })
  async exportInvoicesCsv(@Query() q: DateRangeQueryDto) {
    const invoices = await this.reportsRepository.getInvoicesForExport(
      q.from,
      q.to,
    );
    const csv = createCsv(
      [
        'Invoice No',
        'Date',
        'Order',
        'Customer',
        'Total',
        'Collected',
        'Due',
        'Status',
        'Shipping Charge',
      ],
      invoices.map((i) => ({
        'Invoice No': i.invoiceNumber,
        Date: i.invoiceDate.toISOString(),
        Order: i.orderId,
        Customer: i.order.customer.customerName,
        Total: orderTotal(i.order),
        Collected: orderCollected(i.order),
        Due: orderDue(i.order),
        Status: orderPaymentStatus(i.order),
        'Shipping Charge': i.order.shippingCharge,
      })),
    );
    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="invoices.csv"',
    });
  }

  @Get('export/dispatch/csv')
  @ApiOperation({ summary: 'Export dispatches as CSV (?status=&from=&to=)' })
  async exportDispatchCsv(@Query() q: DispatchExportQueryDto) {
    const rows = await this.reportsRepository.getDispatchesForExport(
      q.status,
      q.from,
      q.to,
    );
    const csv = createCsv(
      ['Order', 'Customer', 'Source', 'Dispatch Status', 'Date', 'Notes'],
      rows.map((d) => ({
        Order: d.orderId,
        Customer: d.order.customer.customerName,
        Source: d.order.orderType,
        'Dispatch Status': d.status,
        Date: (d.dispatchDate ?? d.createdAt).toISOString(),
        Notes: d.notes ?? '',
      })),
    );
    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="dispatch.csv"',
    });
  }

  @Get('export/orders/csv')
  @ApiOperation({ summary: 'Export order report as CSV' })
  async exportOrdersCsv(@Query() filters: OrderFiltersDto) {
    const csv = await this.reportsExportService.exportOrdersCsv(filters);

    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="orders-report.csv"',
    });
  }

  @Get('export/payments/csv')
  @ApiOperation({ summary: 'Export payment report as CSV' })
  async exportPaymentsCsv() {
    const csv = await this.reportsExportService.exportPaymentsCsv();

    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="payments-report.csv"',
    });
  }

  @Get('export/sales/csv')
  @ApiOperation({ summary: 'Export sales report as CSV' })
  async exportSalesCsv() {
    const csv = await this.reportsExportService.exportSalesCsv();

    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="sales-report.csv"',
    });
  }

  @Get('export/products/excel')
  @ApiOperation({ summary: 'Export product report as Excel' })
  async exportProductsExcel() {
    const file = await this.reportsExportService.exportProductsExcel();

    return new StreamableFile(file, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="products-report.xlsx"',
    });
  }

  @Get('export/stock/excel')
  @ApiOperation({ summary: 'Export stock report as Excel' })
  async exportStockExcel() {
    const file = await this.reportsExportService.exportStockExcel();

    return new StreamableFile(file, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="stock-report.xlsx"',
    });
  }

  @Get('export/inventory-movements/excel')
  @ApiOperation({
    summary: 'Export inventory movement report as Excel',
  })
  async exportInventoryMovementsExcel() {
    const file =
      await this.reportsExportService.exportInventoryMovementsExcel();

    return new StreamableFile(file, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="inventory-movements-report.xlsx"',
    });
  }

  @Get('export/orders/excel')
  @ApiOperation({ summary: 'Export order report as Excel' })
  async exportOrdersExcel(@Query() filters: OrderFiltersDto) {
    const file = await this.reportsExportService.exportOrdersExcel(filters);

    return new StreamableFile(file, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="orders-report.xlsx"',
    });
  }

  @Get('export/payments/excel')
  @ApiOperation({ summary: 'Export payment report as Excel' })
  async exportPaymentsExcel() {
    const file = await this.reportsExportService.exportPaymentsExcel();

    return new StreamableFile(file, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="payments-report.xlsx"',
    });
  }

  @Get('export/sales/excel')
  @ApiOperation({ summary: 'Export sales report as Excel' })
  async exportSalesExcel() {
    const file = await this.reportsExportService.exportSalesExcel();

    return new StreamableFile(file, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="sales-report.xlsx"',
    });
  }

  @Get('print/market-day/:marketDayId')
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE)
  @ApiOperation({
    summary: 'Generate print-ready market day sheet',
  })
  async printMarketDay(@Param('marketDayId') marketDayId: string) {
    const html =
      await this.reportsPrintService.generateMarketDayPrint(marketDayId);

    return new StreamableFile(Buffer.from(html, 'utf-8'), {
      type: 'text/html',
      disposition: 'inline',
    });
  }

  @Get('print/car-packing/:marketDayId')
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE)
  @ApiOperation({
    summary: 'A4 packing list per car and pickup point (TASK-27)',
  })
  async printCarPacking(@Param('marketDayId') marketDayId: string) {
    const html = await this.reportsPrintService.generateCarPacking(marketDayId);
    return new StreamableFile(Buffer.from(html, 'utf-8'), {
      type: 'text/html',
      disposition: 'inline; filename="packing-list.html"',
    });
  }

  @Get('print/packing/:marketDayId')
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE)
  @ApiOperation({
    summary: 'Generate print-ready packing and checking sheet',
  })
  async printPacking(@Param('marketDayId') marketDayId: string) {
    const html =
      await this.reportsPrintService.generatePackingPrint(marketDayId);

    return new StreamableFile(Buffer.from(html, 'utf-8'), {
      type: 'text/html',
      disposition: 'inline',
    });
  }

  @Get('print/day-close/:marketDayId')
  @Roles(UserRole.ADMIN, UserRole.EMPLOYEE)
  @ApiOperation({
    summary: 'Generate print-ready day-close summary',
  })
  async printDayClose(@Param('marketDayId') marketDayId: string) {
    const html =
      await this.reportsPrintService.generateDayClosePrint(marketDayId);

    return new StreamableFile(Buffer.from(html, 'utf-8'), {
      type: 'text/html',
      disposition: 'inline',
    });
  }
}
