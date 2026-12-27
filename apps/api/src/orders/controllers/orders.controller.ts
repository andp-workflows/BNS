import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

import { CreateOrderDto, ShippingDto } from '../dto/create-order.dto';
import { ListOrdersDto } from '../dto/list-orders.dto';
import { UpdateOrderStatusDto } from '../dto/update-order-status.dto';
import { OrdersService } from '../services/orders.service';

type AuthenticatedRequest = Request & {
  user?: { id: string; role?: UserRole };
};

@ApiTags('Orders')
@UseGuards(JwtAuthGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Create an order (price from Product Master)' })
  @ApiResponse({
    status: 201,
    description: 'Order created successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Customer missing/inactive/merged, or unitPrice sent',
  })
  async createOrder(
    @Body() dto: CreateOrderDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ordersService.createOrder(dto, request.user?.id);
  }

  @Get()
  @ApiOperation({
    summary:
      'Orders with derived payment/invoice/dispatch status. Filters: source, status, from, to (inclusive, IST day), customerId. Paged only when page/pageSize is sent (pageSize default 25); total in X-Total-Count.',
  })
  @ApiResponse({
    status: 200,
    description: 'Orders fetched successfully',
  })
  async getAllOrders(
    @Query() query: ListOrdersDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { total, records } = await this.ordersService.getAllOrders(query);
    res.setHeader('X-Total-Count', String(total));
    return records;
  }

  @Get('availability')
  @ApiOperation({
    summary:
      'Per product: saleableStock, committed (open orders not packed) and available. ?productIds=a,b',
  })
  @ApiQuery({ name: 'productIds', example: 'uuid-1,uuid-2' })
  async getAvailability(@Query('productIds') productIds = '') {
    return this.ordersService.getAvailability(
      productIds
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order by ID' })
  @ApiResponse({
    status: 200,
    description: 'Order fetched successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Order not found',
  })
  async getOrderById(@Param('id') id: string) {
    return this.ordersService.getOrderById(id);
  }

  @Patch(':id/shipping')
  @ApiOperation({
    summary:
      'Set the shipping charge (409 "Update the invoice?" when an invoice exists and updateInvoice is not sent)',
  })
  async setShipping(
    @Param('id') id: string,
    @Body() dto: ShippingDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ordersService.setShipping(
      id,
      dto.amount,
      dto.updateInvoice,
      request.user?.id,
    );
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update order status' })
  @ApiResponse({
    status: 200,
    description: 'Order status updated successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Order not found',
  })
  @ApiResponse({
    status: 409,
    description:
      'Website orders must be paid before dispatch: record the payment first',
  })
  async updateOrderStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ordersService.updateOrderStatus(
      id,
      dto.status,
      request.user?.id,
      request.user?.role,
    );
  }
}
