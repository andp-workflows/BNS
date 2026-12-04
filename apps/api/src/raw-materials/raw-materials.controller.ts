import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  CreateRawMaterialReferenceDto,
  ListRawMaterialReferencesDto,
} from './raw-materials.dto';
import { RawMaterialsService } from './raw-materials.service';

@ApiTags('Raw-material references')
@Controller('raw-material-references')
export class RawMaterialsController {
  constructor(private readonly service: RawMaterialsService) {}

  @Post()
  @ApiOperation({
    summary:
      'Record a raw material used for a stock lot or a bulk batch (reference only; never stock). Staff + Owner.',
  })
  create(
    @Body() dto: CreateRawMaterialReferenceDto,
    @Req() request: Request & { user: { id: string } },
  ) {
    return this.service.create(dto, request.user.id);
  }

  @Get()
  @ApiOperation({ summary: 'References: ?batchId=&bulkBatchId=&from=&to=' })
  list(@Query() q: ListRawMaterialReferencesDto) {
    return this.service.list(q);
  }

  @Get('materials')
  @ApiOperation({
    summary: 'Distinct material names used before (autocomplete)',
  })
  materials() {
    return this.service.materials();
  }
}
