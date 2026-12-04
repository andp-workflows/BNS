import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsUUID } from 'class-validator';

/** R3 filters. With none of them, GET /reports/incentive-summary keeps its legacy response. */
export class ActivitySummaryQueryDto {
  @ApiPropertyOptional({ enum: ['employee', 'product', 'batch'] })
  @IsOptional()
  @IsIn(['employee', 'product', 'batch'])
  groupBy?: 'employee' | 'product' | 'batch';

  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'Date (IST day) or ISO timestamp',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Inclusive' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ description: 'Stock lot id or bulk batch id' })
  @IsOptional()
  @IsUUID()
  batchId?: string;
}
