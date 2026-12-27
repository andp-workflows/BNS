import { Body, Controller, Get, Patch, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma, UserRole } from '@prisma/client';
import type { Request } from 'express';

import { AuditService } from '../audit/audit.service';
import { Roles } from '../auth/decorators/roles.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import {
  readSettings,
  SETTING_KEYS,
  SettingField,
  storedSettings,
} from './settings';

/** TASK-13 WP-D (BRD 10.15): read by any signed-in user, changed by the Owner. */
@ApiTags('Settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly prisma: PrismaService) {}

  private async view() {
    const [effective, stored, categories] = await Promise.all([
      readSettings(this.prisma),
      storedSettings(this.prisma),
      this.prisma.product.findMany({
        where: { category: { not: null } },
        distinct: ['category'],
        select: { category: true },
        orderBy: { category: 'asc' },
      }),
    ]);
    return {
      ...effective,
      stored,
      paymentModes: ['UPI', 'BANK_TRANSFER', 'HDFC', 'CASH', 'PENDING'],
      roles: [
        { role: 'ADMIN', label: 'Owner' },
        { role: 'EMPLOYEE', label: 'Staff' },
      ],
      productCategories: categories.map((c) => c.category),
    };
  }

  @Get()
  @ApiOperation({
    summary:
      'Settings (business details, low-stock threshold, read-only lists)',
  })
  get() {
    return this.view();
  }

  @Patch()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Owner only: change settings (audited)' })
  async update(
    @Body() dto: UpdateSettingsDto,
    @Req() request: Request & { user?: { id: string } },
  ) {
    const actorId = request.user?.id;
    await this.prisma.$transaction(async (tx) => {
      const before = await storedSettings(tx);
      const changedBefore: Record<string, unknown> = {};
      const changedAfter: Record<string, unknown> = {};
      for (const [field, value] of Object.entries(dto) as [
        SettingField,
        unknown,
      ][]) {
        if (value === undefined) continue;
        const v = typeof value === 'string' ? value.trim() : value;
        if (before[field] === v) continue;
        if ((before[field] ?? '') === '' && v === '') continue;
        await tx.appSetting.upsert({
          where: { key: SETTING_KEYS[field] },
          create: {
            key: SETTING_KEYS[field],
            value: v as Prisma.InputJsonValue,
            updatedById: actorId,
          },
          update: { value: v as Prisma.InputJsonValue, updatedById: actorId },
        });
        changedBefore[field] = before[field];
        changedAfter[field] = v;
      }
      await AuditService.record(
        tx,
        actorId,
        'settings.update',
        'Settings',
        'app',
        changedBefore,
        changedAfter,
      );
    });
    return this.view();
  }
}
