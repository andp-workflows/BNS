import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  StreamableFile,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { createCsv } from '../../reports/utils/csv.util';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { RecordPaymentDto } from '../dto/record-payment.dto';
import { DuesQueryDto } from '../dto/dues-query.dto';
import { PaymentService } from '../services/payment.service';
import { UpdatePaymentDto } from '../dto/update-payment.dto';

type AuthenticatedRequest = Request & { user?: { id: string; role?: string } };

@ApiTags('Payments')
@Controller('payments')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post()
  @ApiOperation({
    summary:
      'Create the payment for an order (amount ≤ order total; PENDING ⇒ amount 0)',
  })
  @ApiResponse({
    status: 201,
    description: 'Payment created successfully',
  })
  @ApiResponse({
    status: 400,
    description:
      'Order missing/CANCELLED, overpayment, or PENDING with an amount',
  })
  @ApiResponse({
    status: 409,
    description: 'Payment already exists for this order',
  })
  async createPayment(
    @Body() dto: CreatePaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.paymentService.createPayment(dto, request.user);
  }

  @Post('record')
  @ApiOperation({
    summary:
      'Record payment: received (added to what was collected) or not received yet (stays due), with an optional shipping charge',
  })
  async record(
    @Body() dto: RecordPaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.paymentService.record(dto, request.user);
  }

  @Get()
  @ApiOperation({ summary: 'Get all payments' })
  @ApiResponse({
    status: 200,
    description: 'Payments fetched successfully',
  })
  async getAllPayments() {
    return this.paymentService.getAllPayments();
  }

  @Get('dues')
  @ApiOperation({
    summary:
      'Open dues (orders + market sales): rows, per-customer totals, total. Filters: customerId, marketDayId, source, status, from, to',
  })
  async getDues(@Query() query: DuesQueryDto) {
    return this.paymentService.getDues(query);
  }

  @Get('dues/export/csv')
  @ApiOperation({ summary: 'Dues as CSV (same filters as GET /payments/dues)' })
  async exportDuesCsv(@Query() query: DuesQueryDto) {
    const { rows } = await this.paymentService.getDues(query);
    const csv = createCsv(
      [
        'Type',
        'Reference',
        'Customer',
        'Date',
        'Total',
        'Collected',
        'Due',
        'Status',
      ],
      rows.map((r) => ({
        Type: r.type,
        Reference: r.reference,
        Customer: r.customerName ?? 'Walk-in',
        Date: r.date.toISOString(),
        Total: r.total ?? '',
        Collected: r.collected,
        Due: r.due,
        Status: r.status,
      })),
    );
    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="dues.csv"',
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get payment by ID' })
  @ApiResponse({
    status: 200,
    description: 'Payment fetched successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Payment not found',
  })
  async getPaymentById(@Param('id') id: string) {
    return this.paymentService.getPaymentById(id);
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Collection history (mode/amount before → after)' })
  async getHistory(@Param('id') id: string) {
    return this.paymentService.getHistory(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Set the CUMULATIVE collected amount (absolute; a retry is safe). Lowering it is Owner only.',
  })
  @ApiResponse({
    status: 200,
    description: 'Payment updated successfully',
  })
  @ApiResponse({ status: 400, description: 'Overpayment' })
  @ApiResponse({ status: 403, description: 'Lowering by Staff' })
  @ApiResponse({
    status: 404,
    description: 'Payment not found',
  })
  async updatePayment(
    @Param('id') id: string,
    @Body() dto: UpdatePaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.paymentService.updatePayment(id, dto, request.user);
  }
}
