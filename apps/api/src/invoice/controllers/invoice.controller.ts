import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  StreamableFile,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { DateRangeQueryDto } from '../../common/date-range.dto';
import { CreateInvoiceDto } from '../dto/create-invoice.dto';
import { InvoiceService } from '../services/invoice.service';
import { InvoicePdfService } from '../services/invoice-pdf.service';

@ApiTags('Invoices')
@Controller('invoices')
export class InvoiceController {
  constructor(
    private readonly invoiceService: InvoiceService,
    private readonly invoicePdfService: InvoicePdfService,
  ) {}

  @Post()
  @ApiOperation({
    summary:
      'Create an invoice (INV-YYYY-NNNN per IST year; order CONFIRMED/DISPATCHED/DELIVERED with a payment > 0)',
  })
  @ApiResponse({
    status: 201,
    description: 'Invoice created successfully',
  })
  @ApiResponse({
    status: 409,
    description: 'Invoice already exists for this order',
  })
  async createInvoice(
    @Body() dto: CreateInvoiceDto,
    @Req() request: Request & { user?: { id: string } },
  ) {
    return this.invoiceService.createInvoice(dto, request.user?.id);
  }

  @Get()
  @ApiOperation({ summary: 'Get all invoices' })
  @ApiResponse({
    status: 200,
    description: 'Invoices fetched successfully',
  })
  async getAllInvoices(@Query() query: DateRangeQueryDto) {
    return this.invoiceService.getAllInvoices(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get invoice by ID' })
  @ApiResponse({
    status: 200,
    description: 'Invoice fetched successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Invoice not found',
  })
  async getInvoiceById(@Param('id') id: string) {
    return this.invoiceService.getInvoiceById(id);
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Generate invoice PDF' })
  @ApiProduces('application/pdf')
  @ApiResponse({
    status: 200,
    description: 'Invoice PDF generated successfully',
    content: {
      'application/pdf': {
        schema: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Invoice not found',
  })
  async getInvoicePdf(@Param('id') id: string): Promise<StreamableFile> {
    const invoice = await this.invoiceService.getInvoiceById(id);

    const pdf = await this.invoicePdfService.generateInvoicePdf(invoice);

    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="invoice-${invoice.invoiceNumber}.pdf"`,
    });
  }
}
