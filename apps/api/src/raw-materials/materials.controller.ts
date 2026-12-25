import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';

import { createCsv } from '../reports/utils/csv.util';
import {
  CreateRawMaterialDto,
  ListReceiptsDto,
  ReceiveRawMaterialDto,
} from './materials.dto';
import { MaterialsService } from './materials.service';
import { UNIT_LABEL } from './units';

type Authed = Request & { user: { id: string } };

/** TASK-26: raw materials that arrive. Owner and Staff, like Batches. */
@ApiTags('Raw materials')
@ApiBearerAuth()
@Controller('raw-materials')
export class MaterialsController {
  constructor(private readonly service: MaterialsService) {}

  @Get()
  @ApiOperation({
    summary: 'Materials with received, used on batches and on hand: ?search=',
  })
  list(@Query('search') search?: string) {
    return this.service.list(search);
  }

  @Post()
  @ApiOperation({ summary: 'Add a material (name and unit)' })
  create(@Body() dto: CreateRawMaterialDto, @Req() req: Authed) {
    return this.service.create(dto, req.user.id);
  }

  @Get('receipts')
  @ApiOperation({ summary: 'Arrivals: ?materialId=&from=&to=' })
  receipts(@Query() q: ListReceiptsDto) {
    return this.service.receipts(q);
  }

  @Get('receipts/export')
  @ApiOperation({ summary: 'Arrivals as .csv, or .xlsx by Accept header' })
  async export(@Query() q: ListReceiptsDto) {
    const rows = await this.service.receipts(q);
    const csv = createCsv(
      [
        'Date received',
        'Material',
        'Quantity',
        'Unit',
        'Supplier',
        'Note',
        'Recorded by',
      ],
      rows.map((r) => ({
        'Date received': r.receivedOn,
        Material: r.material,
        Quantity: r.quantity,
        Unit: UNIT_LABEL[r.unit],
        Supplier: r.supplier ?? '',
        Note: r.note ?? '',
        'Recorded by': r.recordedBy,
      })),
    );
    return new StreamableFile(Buffer.from(csv, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="raw-material-receipts.csv"',
    });
  }

  @Post('receipts')
  @ApiOperation({
    summary: 'Receive: record an arrival; a new material name is added too',
  })
  receive(@Body() dto: ReceiveRawMaterialDto, @Req() req: Authed) {
    return this.service.receive(dto, req.user.id);
  }
}
