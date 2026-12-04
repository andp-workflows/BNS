import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

/** TASK-13 WP-C: one IST calendar day (see common/date-range.ts). */
export class DailySummaryQueryDto {
  @ApiProperty({ example: '2026-11-19' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date!: string;
}
