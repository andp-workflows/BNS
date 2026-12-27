import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';

import { Roles } from '../../auth/decorators/roles.decorator';
import { sheetsWorkbook, uploadLimits, XLSX_TYPE } from '../../excel/sheet';
import { createCsv } from '../../reports/utils/csv.util';
import { dmy } from '../../common/ist';
import { PrismaService } from '../../prisma/prisma.service';
import type { ReportSection } from '../day-report';
import { kitPdf, kitSheets, marketKit } from '../market-kit';
import {
  AddPickupPointDto,
  CancelPreOrderDto,
  CloseCarDto,
  FormImportDto,
  HandOverDto,
  LoadCarDto,
  MarketProductsDto,
  PaperDto,
  PaymentReceivedDto,
  PreOrderDto,
  RouteNameDto,
  UpdatePickupPointDto,
} from '../dto/market-flow.dto';
import {
  FormImportService,
  FormMapping,
} from '../services/form-import.service';
import { MarketFlowService } from '../services/market-flow.service';

type AuthenticatedRequest = Request & { user: { id: string; role?: string } };
interface Upload {
  buffer: Buffer;
  originalname: string;
}
const upload = () =>
  FileInterceptor('file', {
    limits: { fileSize: uploadLimits().maxBytes * 2, files: 1 },
  });
const need = (file: Upload | undefined) => {
  if (!file)
    throw new BadRequestException('Choose the file from Google Forms first.');
  return file;
};
const csvFile = (
  headers: string[],
  rows: Record<string, unknown>[],
  name: string,
) =>
  new StreamableFile(Buffer.from(createCsv(headers, rows), 'utf-8'), {
    type: 'text/csv',
    disposition: `attachment; filename="${name}.csv"`,
  });

/**
 * TASK-27: the farmers market from plan to close.
 * Planning, importing and downloads with customers' numbers are the Owner's; loading, handing
 * over, correcting an order at the stop, selling and closing a car are for Staff too.
 */
@ApiTags('Farmer Market')
@ApiBearerAuth()
@Controller('farmer-market')
export class MarketFlowController {
  constructor(
    private readonly flow: MarketFlowService,
    private readonly forms: FormImportService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('pickup-point-names')
  @ApiOperation({ summary: 'Pickup points used before, to pick from' })
  pickupNames() {
    return this.flow.pickupNames();
  }

  @Get('market-days/:id/board')
  @ApiOperation({
    summary: 'The market day page: cars, pickup points, products, pre-orders',
  })
  board(@Param('id') id: string) {
    return this.flow.board(id);
  }

  @Post('market-days/:id/pickup-points')
  @Roles(UserRole.ADMIN)
  addPoint(
    @Param('id') id: string,
    @Body() dto: AddPickupPointDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.addPickupPoint(id, dto, req.user.id);
  }

  @Patch('pickup-points/:id')
  @Roles(UserRole.ADMIN)
  editPoint(
    @Param('id') id: string,
    @Body() dto: UpdatePickupPointDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.updatePickupPoint(id, dto, req.user.id);
  }

  @Delete('pickup-points/:id')
  @Roles(UserRole.ADMIN)
  removePoint(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.flow.removePickupPoint(id, req.user.id);
  }

  @Post('market-days/:id/routes')
  @Roles(UserRole.ADMIN)
  addRoute(
    @Param('id') id: string,
    @Body() dto: RouteNameDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.addRoute(id, dto.name, req.user.id);
  }

  @Put('market-days/:id/products')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'The products offered at this market, in order' })
  setProducts(
    @Param('id') id: string,
    @Body() dto: MarketProductsDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.setProducts(id, dto, req.user.id);
  }

  @Post('market-days/:id/products/copy-last')
  @Roles(UserRole.ADMIN)
  copyProducts(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.flow.copyProducts(id, req.user.id);
  }

  @Get('market-days/:id/products/google-form/csv')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Product names and prices to paste into the Google Form',
  })
  async googleForm(@Param('id') id: string) {
    const b = await this.flow.board(id);
    return csvFile(
      ['Text for the form', 'Product', 'Price', 'Left', 'What to do'],
      b.products
        .filter((p) => p.listed)
        .map((p) => ({
          'Text for the form': `${p.label}: ₹${p.price}`,
          Product: p.label,
          Price: p.price,
          Left: p.left,
          'What to do': p.soldOut
            ? 'Sold out: remove from your Google Form'
            : p.runningLow
              ? 'Running low'
              : '',
        })),
      'google-form-products',
    );
  }

  @Post('market-days/:id/form-import/preview')
  @Roles(UserRole.ADMIN)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Google Form file: suggested column matching' })
  @UseInterceptors(upload())
  preview(@Param('id') id: string, @UploadedFile() file: Upload | undefined) {
    return this.forms.preview(id, need(file));
  }

  @Post('market-days/:id/form-import')
  @Roles(UserRole.ADMIN)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Check (confirm=false) or import (confirm=true) the answers',
  })
  @UseInterceptors(upload())
  runImport(
    @Param('id') id: string,
    @UploadedFile() file: Upload | undefined,
    @Body() dto: FormImportDto,
    @Req() req: AuthenticatedRequest,
  ) {
    let mapping: FormMapping;
    try {
      mapping = JSON.parse(dto.mapping ?? '') as FormMapping;
    } catch {
      throw new BadRequestException('Match the columns first.');
    }
    return this.forms.run(id, need(file), mapping, {
      confirm: dto.confirm === 'true',
      actorId: req.user.id,
    });
  }

  @Post('market-days/:id/pre-orders')
  addPreOrder(
    @Param('id') id: string,
    @Body() dto: PreOrderDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.createPreOrder(id, dto, req.user.id);
  }

  @Get('market-days/:id/pre-orders/export/csv')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Verification list: customer, mobile, pickup point, items, amount',
  })
  async verification(@Param('id') id: string) {
    const b = await this.flow.board(id);
    const at = new Map(b.pickupPoints.map((p, i) => [p.id, i]));
    return csvFile(
      ['Customer', 'Mobile', 'Pickup point', 'Time', 'Items', 'Amount', 'Note'],
      b.preOrders
        .filter((o) => o.status !== 'CANCELLED')
        .sort(
          (x, y) =>
            (at.get(x.pickupPointId ?? '') ?? 99) -
              (at.get(y.pickupPointId ?? '') ?? 99) ||
            x.customerName.localeCompare(y.customerName),
        )
        .map((o) => ({
          Customer: o.customerName,
          Mobile: o.customerPhone ?? '',
          'Pickup point': o.pickupPoint ?? '',
          Time: o.pickupTime ?? '',
          Items: o.items.map((i) => `${i.quantity} x ${i.label}`).join(', '),
          Amount: o.amount,
          Note: o.note ?? '',
        })),
      'pre-orders-to-check',
    );
  }

  @Get('pre-orders/:id')
  preOrder(@Param('id') id: string) {
    return this.flow.preOrder(id);
  }

  @Patch('pre-orders/:id')
  editPreOrder(
    @Param('id') id: string,
    @Body() dto: PreOrderDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.updatePreOrder(id, dto, req.user.id);
  }

  @Post('pre-orders/:id/cancel')
  cancel(
    @Param('id') id: string,
    @Body() dto: CancelPreOrderDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.cancelPreOrder(id, dto.reason, req.user.id);
  }

  @Post('pre-orders/:id/hand-over')
  @ApiOperation({
    summary: 'Handed over: sales from the car, and how they pay',
  })
  handOver(
    @Param('id') id: string,
    @Body() dto: HandOverDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.handOver(id, dto, req.user.id);
  }

  @Post('orders/:id/payment-received')
  @ApiOperation({ summary: 'The pending money of a market order arrived' })
  received(
    @Param('id') id: string,
    @Body() dto: PaymentReceivedDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.paymentReceived(id, dto.mode, req.user.id);
  }

  @Get('market-days/:id/load-plan')
  loadPlan(@Param('id') id: string) {
    return this.flow.loadPlan(id);
  }

  @Post('market-days/:id/routes/:routeId/load')
  load(
    @Param('id') id: string,
    @Param('routeId') routeId: string,
    @Body() dto: LoadCarDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.loadCar(id, routeId, dto, req.user.id);
  }

  @Get('market-days/:id/routes/:routeId/close')
  closePreview(@Param('id') id: string, @Param('routeId') routeId: string) {
    return this.flow.closePreview(id, routeId);
  }

  @Post('market-days/:id/routes/:routeId/close')
  closeCar(
    @Param('id') id: string,
    @Param('routeId') routeId: string,
    @Body() dto: CloseCarDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.closeCar(id, routeId, dto, req.user.id);
  }

  @Post('market-days/:id/routes/:routeId/paper')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary:
      'Enter one car’s paper sheet: hand-overs, sales, money and what came back, then close the car',
  })
  paper(
    @Param('id') id: string,
    @Param('routeId') routeId: string,
    @Body() dto: PaperDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.flow.enterFromPaper(id, routeId, dto, req.user.id);
  }

  @Get('market-days/:id/kit/pdf')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Market kit to print (A4): one set per car' })
  async kitPdf(@Param('id') id: string) {
    const kit = await marketKit(this.prisma, id);
    return new StreamableFile(await kitPdf(kit), {
      type: 'application/pdf',
      disposition: `attachment; filename="market-kit-${dmy(kit.date)}.pdf"`,
    });
  }

  @Get('market-days/:id/kit/xlsx')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'The same market kit as Excel' })
  async kitXlsx(@Param('id') id: string) {
    const kit = await marketKit(this.prisma, id);
    return new StreamableFile(await sheetsWorkbook(kitSheets(kit)), {
      type: XLSX_TYPE,
      disposition: `attachment; filename="market-kit-${dmy(kit.date)}.xlsx"`,
    });
  }

  @Post('market-days/:id/close')
  closeDay(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.flow.closeDay(id, req.user.id);
  }

  @Get('market-days/:id/report')
  report(@Param('id') id: string) {
    return this.flow.report(id);
  }

  @Get('market-days/:id/report/xlsx')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Day report: combined, per car, per pickup point' })
  async reportFile(@Param('id') id: string) {
    const r = await this.flow.report(id);
    const date = dmy(r.marketDate);
    const sheet = (s: ReportSection, stop = false) => ({
      name: stop ? `At ${s.name}` : s.name,
      rows: [
        [`${s.name}, ${date}, ${r.name}`],
        [],
        [
          'Product',
          ...(s.id ? [] : ['Opening stock']),
          ...(stop
            ? ['Pre-orders handed over', 'Walk-in sold']
            : [
                'Sent for orders',
                'Sent extra',
                'Sent total',
                'Pre-orders handed over',
                'Walk-in sold',
                'Gifts',
                'Samples',
                'Damaged',
                'Came back',
                'Difference',
              ]),
        ],
        ...[...s.rows, { product: 'Total', opening: null, ...s.totals }].map(
          (x) => [
            x.product,
            ...(s.id ? [] : [x.opening]),
            ...(stop
              ? [x.handedOver, x.walkIn]
              : [
                  x.sentOrders,
                  x.sentExtra,
                  x.sent,
                  x.handedOver,
                  x.walkIn,
                  x.gift,
                  x.sample,
                  x.damage,
                  x.returned,
                  x.difference,
                ]),
          ],
        ),
        [],
        ['Money', 'Amount (₹)'],
        ['Cash', s.money.cash],
        ['UPI received', s.money.upi],
        ['Card', s.money.card],
        ...(s.money.other ? [['Bank transfer', s.money.other]] : []),
        ['Received', s.money.received],
        ['UPI pending', s.money.upiPending],
        ['Pay later', s.money.payLater],
        ['Total sales', s.money.total],
        [],
        ['Pre-orders', 'Count'],
        ['Handed over', s.preOrders.handedOver],
        ['Not collected', s.preOrders.uncollected],
        ...(s.note ? [[], [`Note at closing: ${s.note}`]] : []),
      ] as (string | number | null)[][],
    });
    return new StreamableFile(
      await sheetsWorkbook([
        sheet(r.combined),
        ...r.cars.map((c) => sheet(c)),
        ...r.pickupPoints.map((p) => sheet(p, true)),
      ]),
      {
        type: XLSX_TYPE,
        disposition: `attachment; filename="day-report-${date}.xlsx"`,
      },
    );
  }
}
