import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { csvToXlsx, XLSX_TYPE } from '../../excel/sheet';
import { wantsXlsx } from '../../excel/xlsx-export.interceptor';
import { CreateSaleDto } from '../dto/create-sale.dto';
import { SalesService } from '../services/sales.service';
import { ClearSalePaymentDto } from '../dto/clear-sale-payment.dto';
import { PaymentReportQueryDto } from '../dto/payment-report-query.dto';

@ApiTags('Sales')
@ApiBearerAuth()
@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Post()
  @ApiOperation({ summary: 'Create a sales record' })
  create(@Body() createSaleDto: CreateSaleDto) {
    return this.salesService.create(createSaleDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all sales records' })
  findAll() {
    return this.salesService.findAll();
  }

  @Get('payment-report')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get payment report with optional filters' })
  getPaymentReport(@Query() filters: PaymentReportQueryDto) {
    return this.salesService.getPaymentReport(filters);
  }

  @Get('pending-payments')
  @ApiOperation({
    summary:
      'Get pending payments and total outstanding amount (?marketDayId= for one market day)',
  })
  async getPendingPayments(@Query('marketDayId') marketDayId?: string) {
    return this.salesService.getPendingPayments(marketDayId || undefined);
  }

  @Get('payment-report/export')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Export payment report as CSV' })
  async exportPaymentReportCsv(
    @Query() filters: PaymentReportQueryDto,
    @Res() res: Response,
    @Req() req: Request,
  ) {
    const csv = await this.salesService.exportPaymentReportCsv(filters);

    // TASK-21 WP-D: the same rows as .xlsx when the caller accepts Excel.
    if (wantsXlsx(req)) {
      res.setHeader('Content-Type', XLSX_TYPE);
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="payment-report.xlsx"',
      );
      res.send(await csvToXlsx(csv, 'Payment report'));
      return;
    }

    const filename = 'payment-report.csv';

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    res.send('\uFEFF' + csv);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get sales record by ID' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.salesService.findOne(id);
  }

  @Patch(':id/payment')
  @ApiOperation({ summary: 'Record a payment against a pending sale' })
  async clearPayment(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ClearSalePaymentDto,
    @Req() request: Request & { user?: { id: string } },
  ) {
    return this.salesService.clearPayment(id, dto, request.user?.id);
  }

  @Get(':id/payment-history')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get payment history for a sale' })
  getPaymentHistory(@Param('id', ParseUUIDPipe) id: string) {
    return this.salesService.getPaymentHistory(id);
  }
}
