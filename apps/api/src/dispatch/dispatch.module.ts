import { Module } from '@nestjs/common';

import { DispatchController } from './controllers/dispatch.controller';
import { DispatchRepository } from './repositories/dispatch.repository';
import { DispatchService } from './services/dispatch.service';

@Module({
  controllers: [DispatchController],
  providers: [DispatchService, DispatchRepository],
})
export class DispatchModule {}
