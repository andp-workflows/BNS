import { Module } from '@nestjs/common';

import { CustomersModule } from '../customers/customers.module';
import { FarmerMarketModule } from '../farmer-market/farmer-market.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ProductsModule } from '../products/products.module';
import { ImportsService } from './imports';
import { ImportsController } from './imports.controller';

/** TASK-21 WP-D: Excel templates and imports. */
@Module({
  imports: [PrismaModule, ProductsModule, CustomersModule, FarmerMarketModule],
  controllers: [ImportsController],
  providers: [ImportsService],
})
export class ExcelModule {}
