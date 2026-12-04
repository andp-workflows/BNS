import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/products.module';
import { BatchesController } from './controllers/batches.controller';
import { BatchesService } from './services/batches.service';
import { BatchRepository } from './repositories/batch.repository';
import { BulkBatchesController } from './bulk/bulk-batches.controller';
import { BulkBatchesService } from './bulk/bulk-batches.service';

@Module({
  imports: [ProductsModule],
  controllers: [BatchesController, BulkBatchesController],
  providers: [BatchesService, BatchRepository, BulkBatchesService],
  exports: [BatchesService],
})
export class BatchesModule {}
