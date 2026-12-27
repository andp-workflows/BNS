import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsModule } from '../products/products.module';
import { FarmerMarketController } from './controllers/farmer-market.controller';
import { FarmerMarketRepository } from './repositories/farmer-market.repository';
import { MarketFlowController } from './controllers/market-flow.controller';
import { FormImportService } from './services/form-import.service';
import { MarketFlowService } from './services/market-flow.service';
import { FarmerMarketService } from './services/farmer-market.service';

@Module({
  imports: [ProductsModule],
  // The flow first: its fixed paths must win over market-days/:id.
  controllers: [MarketFlowController, FarmerMarketController],
  providers: [
    PrismaService,
    FarmerMarketRepository,
    FarmerMarketService,
    MarketFlowService,
    FormImportService,
  ],
  exports: [FarmerMarketRepository, FarmerMarketService, MarketFlowService],
})
export class FarmerMarketModule {}
