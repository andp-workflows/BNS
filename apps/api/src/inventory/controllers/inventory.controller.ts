import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';

import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PrismaService } from '../../prisma/prisma.service';
import { OpeningStockImportDto } from '../dto/opening-stock-import.dto';
import { importOpeningStock, OPENING_STOCK_TEMPLATE } from '../opening-stock';
import { CreateStockMovementDto } from '../dto/create-stock-movement.dto';
import { InventoryService } from '../services/inventory.service';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    role?: string;
  };
}

@ApiTags('Inventory')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('inventory')
export class InventoryController {
  constructor(
    private readonly inventoryService: InventoryService,
    private readonly prisma: PrismaService,
  ) {}

  /** TASK-13 WP-D: opening-stock template (Owner only). */
  @Get('opening-stock/template')
  @Roles(UserRole.ADMIN)
  openingStockTemplate() {
    return new StreamableFile(Buffer.from(OPENING_STOCK_TEMPLATE, 'utf-8'), {
      type: 'text/csv',
      disposition: 'attachment; filename="opening-stock-template.csv"',
    });
  }

  /** TASK-13 WP-D: dry run (confirm=false) or import (confirm=true), Owner only. */
  @Post('opening-stock/import')
  @Roles(UserRole.ADMIN)
  importOpeningStock(
    @Body() dto: OpeningStockImportDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return importOpeningStock(this.prisma, {
      csv: dto.csv,
      fileName: dto.fileName,
      confirm: dto.confirm === true,
      actorId: request.user.id,
    });
  }

  @Post('stock-movements')
  async createStockMovement(
    @Body() createStockMovementDto: CreateStockMovementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventoryService.createStockMovement(
      createStockMovementDto,
      request.user.id,
      request.user.role,
    );
  }

  @Get('stock-movements')
  async findAllStockMovements() {
    return this.inventoryService.findAllStockMovements();
  }

  @Get('batches/:batchId/stock-movements')
  async findStockMovementsByBatchId(@Param('batchId') batchId: string) {
    return this.inventoryService.findStockMovementsByBatchId(batchId);
  }

  @Get('stock-movements/:id')
  async findStockMovementById(@Param('id') id: string) {
    return this.inventoryService.findStockMovementById(id);
  }
}
