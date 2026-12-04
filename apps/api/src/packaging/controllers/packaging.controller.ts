import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreatePackagingDto } from '../dto/create-packaging.dto';
import { UpdatePackagingStatusDto } from '../dto/update-packaging-status.dto';
import { PackagingService } from '../services/packaging.service';

@ApiTags('Packaging')
@Controller('packagings')
export class PackagingController {
  constructor(private readonly packagingService: PackagingService) {}

  @Post()
  @ApiOperation({ summary: 'Create packaging for an order' })
  create(@Body() createPackagingDto: CreatePackagingDto) {
    return this.packagingService.create(createPackagingDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all packaging records' })
  findAll() {
    return this.packagingService.findAll();
  }

  @Get(':id/batch-options')
  @ApiOperation({
    summary:
      'Batches per product of the order: unexpired, with stock, sorted by expiry (display only, nothing pre-selected)',
  })
  batchOptions(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.packagingService.batchOptions(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get packaging by ID' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.packagingService.findOne(id);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary:
      'Mark packed with lines [{ productId, batchId, quantity }]; stock leaves the batches now (TASK-13)',
  })
  updateStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updatePackagingStatusDto: UpdatePackagingStatusDto,
    @Req() request: Request & { user?: { id: string } },
  ) {
    return this.packagingService.updateStatus(
      id,
      updatePackagingStatusDto.status,
      request.user?.id,
      updatePackagingStatusDto.lines,
    );
  }
}
