import { Module } from '@nestjs/common';

import { SettingsController } from './settings.controller';

/** TASK-13 WP-D (BRD 10.15). PrismaService comes from the global PrismaModule. */
@Module({
  controllers: [SettingsController],
})
export class SettingsModule {}
