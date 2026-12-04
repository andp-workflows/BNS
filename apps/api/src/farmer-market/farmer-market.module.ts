import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsModule } from '../products/products.module';
import { FarmerMarketController } from './controllers/farmer-market.controller';
import { FarmerMarketRepository } from './repositories/farmer-market.repository';
import { FarmerMarketService } from './services/farmer-market.service';

@Module({
  imports: [ProductsModule],
  controllers: [FarmerMarketController],
  providers: [PrismaService, FarmerMarketRepository, FarmerMarketService],
  exports: [FarmerMarketRepository, FarmerMarketService],
})
export class FarmerMarketModule {}
