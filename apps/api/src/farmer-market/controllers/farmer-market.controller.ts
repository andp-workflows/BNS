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
import type { Request } from 'express';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CreateMarketDayDto } from '../dto/create-market-day.dto';
import { FarmerMarketService } from '../services/farmer-market.service';
import { UpdateMarketDayStatusDto } from '../dto/update-market-day-status.dto';
import { CreateFarmerMarketOrderDto } from '../dto/create-farmer-market-order.dto';
import { CreateFarmerMarketOrderItemDto } from '../dto/create-farmer-market-order-item.dto';
import { CreateMarketStockDto } from '../dto/create-market-stock.dto';
import { CreateFarmerMarketMovementDto } from '../dto/create-farmer-market-movement.dto';
import { WalkInDto } from '../dto/walk-in.dto';
import { UpdateMarketDayVenueDto } from '../dto/update-market-day-venue.dto';
import { UserRole } from '@prisma/client';
import { Roles } from '../../auth/decorators/roles.decorator';

type AuthenticatedRequest = Request & {
  user: {
    id: string;
    role?: string;
  };
};

@ApiTags('Farmer Market')
@Controller('farmer-market')
export class FarmerMarketController {
  constructor(private readonly farmerMarketService: FarmerMarketService) {}

  @Post('market-days')
  @ApiOperation({ summary: 'Create a farmer market day' })
  @ApiResponse({ status: 201, description: 'Market day created successfully' })
  @ApiResponse({ status: 409, description: 'Market day already exists' })
  async createMarketDay(@Body() dto: CreateMarketDayDto) {
    return this.farmerMarketService.createMarketDay(dto);
  }

  @Post('orders')
  @ApiOperation({ summary: 'Create a farmer market order' })
  @ApiResponse({
    status: 201,
    description: 'Farmer market order created successfully',
  })
  @ApiResponse({ status: 404, description: 'Market day not found' })
  @ApiResponse({
    status: 409,
    description: 'Orders cannot be created for a locked or closed market day',
  })
  async createOrder(
    @Body() dto: CreateFarmerMarketOrderDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.farmerMarketService.createOrder(dto, request.user.id);
  }

  @Get('market-days')
  @ApiOperation({ summary: 'Get all farmer market days' })
  @ApiResponse({
    status: 200,
    description: 'Market days fetched successfully',
  })
  async getAllMarketDays() {
    return this.farmerMarketService.getAllMarketDays();
  }

  @Post('order-items')
  @ApiOperation({ summary: 'Add an item to a farmer market order' })
  @ApiResponse({
    status: 201,
    description: 'Order item created successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Farmer market order or market day not found',
  })
  @ApiResponse({
    status: 409,
    description: 'Order items cannot be added to a locked or closed market day',
  })
  async createOrderItem(@Body() dto: CreateFarmerMarketOrderItemDto) {
    return this.farmerMarketService.createOrderItem(dto);
  }

  @Get('orders/:id')
  @ApiOperation({ summary: 'Get a farmer market order by ID' })
  @ApiResponse({
    status: 200,
    description: 'Farmer market order fetched successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Farmer market order not found',
  })
  async getOrderById(@Param('id') id: string) {
    return this.farmerMarketService.getOrderById(id);
  }

  @Get('market-days/:marketDayId/orders')
  @ApiOperation({ summary: 'Get all orders for a farmer market day' })
  @ApiResponse({
    status: 200,
    description: 'Farmer market orders fetched successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Market day not found',
  })
  async getOrdersByMarketDay(@Param('marketDayId') marketDayId: string) {
    return this.farmerMarketService.getOrdersByMarketDay(marketDayId);
  }

  @Get('market-days/:marketDayId/market-stocks')
  @ApiOperation({ summary: 'Get market stock for a farmer market day' })
  @ApiResponse({
    status: 200,
    description: 'Market stock fetched successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Market day not found',
  })
  async getMarketStocksByMarketDay(@Param('marketDayId') marketDayId: string) {
    return this.farmerMarketService.getMarketStocksByMarketDay(marketDayId);
  }

  @Get('market-days/:id')
  @ApiOperation({ summary: 'Get a farmer market day by ID' })
  @ApiResponse({
    status: 200,
    description: 'Market day fetched successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Market day not found',
  })
  async getMarketDayById(@Param('id') id: string) {
    return this.farmerMarketService.getMarketDayById(id);
  }

  @Patch('market-days/:id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Change the venue of a DRAFT or LOCKED market day (Owner only)',
  })
  @ApiResponse({
    status: 409,
    description: 'CLOSED day or duplicate date + venue',
  })
  async updateMarketDayVenue(
    @Param('id') id: string,
    @Body() dto: UpdateMarketDayVenueDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.farmerMarketService.updateMarketDayVenue(
      id,
      dto.venue,
      request.user.id,
    );
  }

  @Patch('market-days/:id/status')
  @ApiOperation({ summary: 'Update farmer market day status' })
  @ApiResponse({
    status: 200,
    description: 'Market day status updated successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Market day not found',
  })
  async updateMarketDayStatus(
    @Param('id') id: string,
    @Body() dto: UpdateMarketDayStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.farmerMarketService.updateMarketDayStatus(
      id,
      dto.status,
      request.user,
      dto.note,
    );
  }

  @Get('market-days/:id/stock-lines')
  @ApiOperation({
    summary:
      'Per product batch at this market: sent, sold, pending, gift, sample, damage, returned, remaining',
  })
  async getMarketDayLines(
    @Param('id') id: string,
    @Query('routeId') routeId?: string,
  ) {
    return this.farmerMarketService.getMarketDayLines(id, routeId);
  }

  @Get('market-days/:id/product-totals')
  @ApiOperation({
    summary:
      'Market preparation per product: pre-ordered, sent, extra = sent − pre-ordered, short (TASK-13, D47)',
  })
  async getProductTotals(@Param('id') id: string) {
    return this.farmerMarketService.getProductTotals(id);
  }

  @Post('market-days/:id/walk-in')
  @ApiOperation({
    summary:
      'Fast walk-in sale: WALK_IN order + items + one FARMER_MARKET sale per line (day must be LOCKED)',
  })
  @ApiResponse({
    status: 400,
    description: 'More than what is left at this market',
  })
  async createWalkIn(
    @Param('id') id: string,
    @Body() dto: WalkInDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.farmerMarketService.createWalkIn(id, dto, request.user.id);
  }

  @Post('market-stocks')
  @ApiOperation({ summary: 'Add stock sent to a farmer market' })
  @ApiResponse({
    status: 201,
    description: 'Market stock created successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Market day, product, or batch not found',
  })
  async createMarketStock(
    @Body() dto: CreateMarketStockDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.farmerMarketService.createMarketStock(
      dto.marketDayId,
      dto.productId,
      dto.batchId,
      dto.quantitySent,
      request.user.id,
      dto.routeId,
      dto.crate,
    );
  }

  @Post('market-movements')
  @ApiOperation({ summary: 'Record a farmer market stock movement' })
  @ApiResponse({
    status: 201,
    description: 'Farmer market movement recorded successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Market day, product, or batch not found',
  })
  @ApiResponse({
    status: 409,
    description: 'Movement cannot be recorded for the current market day',
  })
  async createFarmerMarketMovement(
    @Body() dto: CreateFarmerMarketMovementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.farmerMarketService.createFarmerMarketMovement(
      dto,
      request.user.id,
    );
  }
}
