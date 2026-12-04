import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsUUID } from 'class-validator';

/** P6 filters for GET /payments/dues and its CSV. */
export class DuesQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  marketDayId?: string;

  @ApiPropertyOptional({ enum: ['ORDER', 'MARKET'] })
  @IsOptional()
  @IsIn(['ORDER', 'MARKET'])
  source?: 'ORDER' | 'MARKET';

  @ApiPropertyOptional({ enum: ['UNPAID', 'PARTIAL'] })
  @IsOptional()
  @IsIn(['UNPAID', 'PARTIAL'])
  status?: 'UNPAID' | 'PARTIAL';

  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    example: '2026-11-30',
    description: 'Inclusive (IST day)',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}
