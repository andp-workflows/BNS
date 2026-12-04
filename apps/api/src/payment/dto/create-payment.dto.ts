import { ApiProperty } from '@nestjs/swagger';
import { PaymentMode } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsUUID,
  Min,
} from 'class-validator';

export class CreatePaymentDto {
  @ApiProperty({
    example: '62b3dd17-ec17-4b93-8411-4455b0cef014',
    description: 'Order ID',
  })
  @IsUUID()
  @IsNotEmpty()
  orderId!: string;

  @ApiProperty({
    example: 'UPI',
    enum: PaymentMode,
    description: 'Payment mode',
  })
  @IsEnum(PaymentMode)
  @IsNotEmpty()
  mode!: PaymentMode;

  @ApiProperty({
    example: 298,
    description: 'Payment amount',
  })
  @IsNumber()
  @Min(0)
  amount!: number;

  @ApiProperty({
    example: '2026-09-22T12:00:00.000Z',
    required: false,
    description: 'Payment date in ISO 8601 format',
  })
  @IsOptional()
  @IsDateString()
  paymentDate?: string;
}
