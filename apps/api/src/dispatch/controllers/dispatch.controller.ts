import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { CreateDispatchDto } from '../dto/create-dispatch.dto';
import { UpdateDispatchStatusDto } from '../dto/update-dispatch-status.dto';
import { DispatchService } from '../services/dispatch.service';

@ApiTags('Dispatches')
@Controller('dispatches')
export class DispatchController {
  constructor(private readonly dispatchService: DispatchService) {}

  @Post()
  @ApiOperation({ summary: 'Create a dispatch' })
  @ApiResponse({
    status: 201,
    description: 'Dispatch created successfully',
  })
  @ApiResponse({
    status: 409,
    description: 'Dispatch already exists for this order',
  })
  async createDispatch(@Body() dto: CreateDispatchDto) {
    return await this.dispatchService.createDispatch(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all dispatches' })
  @ApiResponse({
    status: 200,
    description: 'Dispatches fetched successfully',
  })
  async getAllDispatches() {
    return await this.dispatchService.getAllDispatches();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get dispatch by ID' })
  @ApiResponse({
    status: 200,
    description: 'Dispatch fetched successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Dispatch not found',
  })
  async getDispatchById(@Param('id') id: string) {
    return await this.dispatchService.getDispatchById(id);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update dispatch status' })
  @ApiResponse({
    status: 200,
    description: 'Dispatch status updated successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Dispatch not found',
  })
  async updateDispatchStatus(
    @Param('id') id: string,
    @Body() dto: UpdateDispatchStatusDto,
    @Req() request: Request & { user?: { id: string } },
  ) {
    return await this.dispatchService.updateDispatchStatus(
      id,
      dto,
      request.user?.id,
    );
  }
}
