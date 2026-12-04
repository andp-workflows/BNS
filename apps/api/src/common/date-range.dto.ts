import { ApiPropertyOptional } from '@nestjs/swagger';
import { DispatchStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional } from 'class-validator';

/** from/to (inclusive, IST day) — see common/date-range.ts. */
export class DateRangeQueryDto {
  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Inclusive' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class DispatchExportQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional({ enum: DispatchStatus })
  @IsOptional()
  @IsEnum(DispatchStatus)
  status?: DispatchStatus;
}
