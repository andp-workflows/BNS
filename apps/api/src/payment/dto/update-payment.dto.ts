import { ApiProperty } from '@nestjs/swagger';
import { PaymentMode } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsDate, IsEnum, IsNumber, IsOptional, Min } from 'class-validator';

export class UpdatePaymentDto {
  @ApiProperty({
    example: 'CASH',
    enum: PaymentMode,
    required: false,
    description: 'Updated payment mode',
  })
  @IsOptional()
  @IsEnum(PaymentMode)
  mode?: PaymentMode;

  @ApiProperty({
    example: 298,
    required: false,
    description: 'Updated payment amount',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @ApiProperty({
    example: '2026-09-22T12:00:00.000Z',
    required: false,
    description: 'Updated payment date',
  })
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  paymentDate?: Date;
}
