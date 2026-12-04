import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';

import { Roles } from '../../auth/decorators/roles.decorator';
import { CreateCustomerDto } from '../dto/create-customer.dto';
import { ListCustomersQueryDto } from '../dto/list-customers-query.dto';
import { MergeCustomerDto } from '../dto/merge-customer.dto';
import { UpdateCustomerDto } from '../dto/update-customer.dto';
import { CustomersService } from '../services/customers.service';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    role: UserRole;
  };
}

@ApiBearerAuth()
@ApiTags('Customers')
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Post()
  @ApiOperation({ summary: 'Create a customer (Owner and Staff)' })
  @ApiResponse({ status: 201, description: 'Customer created successfully' })
  @ApiResponse({
    status: 409,
    description:
      'Phone already used; resend with confirmDifferentPerson=true to create a separate person',
  })
  async createCustomer(
    @Body() dto: CreateCustomerDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.customersService.createCustomer(dto, request.user?.id);
  }

  @Get()
  @ApiOperation({
    summary: 'List customers (q, page, pageSize). Merged customers excluded.',
  })
  @ApiResponse({ status: 200, description: 'Customers fetched successfully' })
  async listCustomers(@Query() query: ListCustomersQueryDto) {
    return this.customersService.listCustomers(query);
  }

  @Get('search')
  @ApiOperation({ summary: 'Search customers by name, phone, or email' })
  @ApiResponse({
    status: 200,
    description: 'Customers matching the search were fetched successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Search value is required',
  })
  async searchCustomers(@Query('search') search: string) {
    if (!search?.trim()) {
      throw new BadRequestException('Search value is required');
    }

    return this.customersService.searchCustomers(search.trim());
  }

  @Get(':id/history')
  @ApiOperation({ summary: 'Get customer order and payment history' })
  @ApiResponse({
    status: 200,
    description: 'Customer history fetched successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Customer not found',
  })
  async getCustomerHistory(@Param('id') id: string) {
    return this.customersService.getCustomerHistory(id);
  }

  @Get(':id/profile')
  @ApiOperation({
    summary:
      'Customer profile: live orders, market purchases, gifts/samples, historical orders and summary',
  })
  async getProfile(@Param('id') id: string) {
    return this.customersService.getProfile(id);
  }

  @Get(':id/possible-duplicates')
  @ApiOperation({
    summary:
      'Possible duplicates: same name (one has no phone) or same phone with a different name',
  })
  async getPossibleDuplicates(@Param('id') id: string) {
    return this.customersService.getPossibleDuplicates(id);
  }

  @Post(':id/merge')
  @HttpCode(200)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Merge sourceId INTO this customer (Owner only)' })
  @ApiResponse({ status: 400, description: 'Merging into self' })
  @ApiResponse({ status: 409, description: 'Customer already merged' })
  async mergeCustomer(
    @Param('id') id: string,
    @Body() dto: MergeCustomerDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.customersService.mergeCustomer(
      id,
      dto.sourceId,
      request.user?.id,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get customer by ID' })
  @ApiResponse({
    status: 200,
    description: 'Customer fetched successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Customer not found',
  })
  async getCustomerById(@Param('id') id: string) {
    return this.customersService.getCustomerById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a customer' })
  @ApiResponse({
    status: 200,
    description: 'Customer updated successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Customer not found',
  })
  async updateCustomer(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.customersService.updateCustomer(id, dto, request.user?.id);
  }
}
