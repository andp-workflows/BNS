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
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';

import { Roles } from '../../auth/decorators/roles.decorator';
import { CreateProductDto } from '../dto/create-product.dto';
import { ListProductsQueryDto } from '../dto/list-products-query.dto';
import { UpdateProductDto } from '../dto/update-product.dto';
import { ProductsService } from '../services/products.service';

interface AuthenticatedRequest extends Request {
  user: { id: string; role: UserRole };
}

@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Create a product (Owner only)' })
  async createProduct(
    @Body() createProductDto: CreateProductDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.productsService.createProduct(createProductDto, req.user?.id);
  }

  @Get()
  @ApiOperation({ summary: 'List products (?active=&website=&q=&category=)' })
  async findAllProducts(@Query() query: ListProductsQueryDto) {
    return this.productsService.findAllProducts(query);
  }

  @Get(':id')
  async findProductById(@Param('id') id: string) {
    return this.productsService.findProductById(id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update a product (Owner only). No delete.' })
  async updateProduct(
    @Param('id') id: string,
    @Body() updateProductDto: UpdateProductDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.productsService.updateProduct(
      id,
      updateProductDto,
      req.user?.id,
    );
  }
}
