import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';

import { CreateBatchDto } from '../dto/create-batch.dto';
import { UpdateBatchDto } from '../dto/update-batch.dto';
import { BatchesService } from '../services/batches.service';
import { CreateBatchProductionDto } from '../dto/create-batch-production.dto';
import { PackBatchProductionDto } from '../dto/pack-batch-production.dto';
import type { Request } from 'express';

import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
  };
}

@ApiBearerAuth()
@Controller('batches')
export class BatchesController {
  constructor(private readonly batchesService: BatchesService) {}

  @Post()
  async createBatch(
    @Body() createBatchDto: CreateBatchDto,
    @Req() request?: AuthenticatedRequest,
  ) {
    return this.batchesService.createBatch(createBatchDto, request?.user?.id);
  }

  @Get()
  async findAllBatches() {
    return this.batchesService.findAllBatches();
  }

  @Get('stock-summary')
  async getProductStockSummary() {
    return this.batchesService.getProductStockSummary();
  }

  @ApiOperation({
    summary: 'Production entries of a stock lot (lots without a bulk batch)',
  })
  @Get(':id/production')
  async findBatchProductions(@Param('id') id: string) {
    return this.batchesService.findBatchProductions(id);
  }

  @ApiOperation({
    summary:
      'Batch card: owner, created by, production and packing (who/when), raw-material references, stock movements with user',
  })
  @Get(':id/card')
  async getBatchCard(@Param('id') id: string) {
    return this.batchesService.getBatchCard(id);
  }

  @Get(':id/stock-summary')
  async getBatchStockSummary(@Param('id') id: string) {
    return this.batchesService.getBatchStockSummary(id);
  }

  @Get(':id')
  async findBatchById(@Param('id') id: string) {
    return this.batchesService.findBatchById(id);
  }

  @Patch(':id')
  async updateBatch(
    @Param('id') id: string,
    @Body() updateBatchDto: UpdateBatchDto,
    @Req() request?: AuthenticatedRequest,
  ) {
    return this.batchesService.updateBatch(
      id,
      updateBatchDto,
      request?.user?.id,
    );
  }

  @ApiOperation({
    summary:
      'Record production on a stock lot. 409 for lots packed from a bulk batch.',
  })
  @Post(':id/production')
  async createBatchProduction(
    @Param('id') id: string,
    @Body() dto: CreateBatchProductionDto,
    @Req() request?: AuthenticatedRequest,
  ) {
    return this.batchesService.createBatchProduction(
      id,
      {
        manufacturedQuantity: dto.manufacturedQuantity,
        notes: dto.notes,
      },
      request?.user?.id,
    );
  }

  @ApiOperation({
    summary:
      'Pack part of a production entry into this lot (partial packs allowed). 409 for lots packed from a bulk batch.',
  })
  @Post(':id/production/:productionId/pack')
  async packBatchProduction(
    @Param('id') id: string,
    @Param('productionId') productionId: string,
    @Body() dto: PackBatchProductionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.batchesService.packBatchProduction(
      id,
      productionId,
      dto.packedQuantity,
      request.user.id,
    );
  }
}
