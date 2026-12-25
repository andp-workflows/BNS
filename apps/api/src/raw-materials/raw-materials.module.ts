import { Module } from '@nestjs/common';

import { MaterialsController } from './materials.controller';
import { MaterialsService } from './materials.service';
import { RawMaterialsController } from './raw-materials.controller';
import { RawMaterialsService } from './raw-materials.service';

@Module({
  controllers: [RawMaterialsController, MaterialsController],
  providers: [RawMaterialsService, MaterialsService],
  exports: [MaterialsService],
})
export class RawMaterialsModule {}
