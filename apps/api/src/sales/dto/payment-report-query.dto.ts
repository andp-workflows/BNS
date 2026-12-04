import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMode } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional } from 'class-validator';

export class PaymentReportQueryDto {
  @ApiPropertyOptional({
    example: '2026-10-01',
    description: 'Include payments from this date (inclusive)',
  })
  @IsOptional()
  @IsDateString()
  fromDate?: string;

  @ApiPropertyOptional({
    example: '2026-10-28',
    description: 'Include payments up to this date (inclusive)',
  })
  @IsOptional()
  @IsDateString()
  toDate?: string;

  @ApiPropertyOptional({
    enum: PaymentMode,
    example: PaymentMode.UPI,
    description: 'Filter by payment mode',
  })
  @IsOptional()
  @IsEnum(PaymentMode)
  mode?: PaymentMode;
}
