import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';

import { Roles } from '../../auth/decorators/roles.decorator';
import {
  BulkWastageDto,
  CreateBulkBatchDto,
  ListBulkBatchesQueryDto,
  PackBulkBatchDto,
  UpdateBulkBatchDto,
} from './bulk-batch.dto';
import { BulkBatchesService } from './bulk-batches.service';

interface AuthenticatedRequest extends Request {
  user: { id: string; role: UserRole };
}

@ApiBearerAuth()
@ApiTags('Bulk batches (manufacturing)')
@Controller('bulk-batches')
export class BulkBatchesController {
  constructor(private readonly service: BulkBatchesService) {}

  @Post()
  @ApiOperation({ summary: 'Record a manufactured bulk lot (Owner and Staff)' })
  create(@Body() dto: CreateBulkBatchDto, @Req() req: AuthenticatedRequest) {
    return this.service.create(dto, req.user.id);
  }

  @Get()
  @ApiOperation({ summary: 'List bulk batches (?q=&status=open|all)' })
  list(@Query() query: ListBulkBatchesQueryDto) {
    return this.service.list(query);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Bulk batch detail: summary, SKU stock lots, packing runs, wastages',
  })
  detail(@Param('id') id: string) {
    return this.service.detail(id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Edit a bulk batch (Owner only)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateBulkBatchDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.update(id, dto, req.user.id);
  }

  @Post(':id/pack')
  @ApiOperation({
    summary:
      'Pack bulk into sellable SKUs (all-or-nothing). Creates/tops up one child batch per SKU.',
  })
  pack(
    @Param('id') id: string,
    @Body() dto: PackBulkBatchDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.pack(id, dto, req.user.id);
  }

  @Post(':id/wastage')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Record bulk wastage (Owner only)' })
  wastage(
    @Param('id') id: string,
    @Body() dto: BulkWastageDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.recordWastage(id, dto, req.user.id);
  }
}
