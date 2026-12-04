import { Module } from '@nestjs/common';
import { PackagingController } from './controllers/packaging.controller';
import { PackagingRepository } from './repositories/packaging.repository';
import { PackagingService } from './services/packaging.service';

@Module({
  controllers: [PackagingController],
  providers: [PackagingService, PackagingRepository],
  exports: [PackagingService],
})
export class PackagingModule {}
