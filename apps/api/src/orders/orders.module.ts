import { Module } from '@nestjs/common';

import { BatchesModule } from '../batches/batches.module';

import { OrdersController } from './controllers/orders.controller';
import { OrderRepository } from './repositories/order.repository';
import { OrdersService } from './services/orders.service';

@Module({
  imports: [BatchesModule],
  controllers: [OrdersController],
  providers: [OrdersService, OrderRepository],
})
export class OrdersModule {}
