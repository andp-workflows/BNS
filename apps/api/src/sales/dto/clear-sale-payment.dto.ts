import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { PaymentMode } from '@prisma/client';

export class ClearSalePaymentDto {
  @ApiProperty({
    example: 250,
    description: 'Amount received from the customer',
  })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amountReceived!: number;

  @ApiProperty({
    enum: PaymentMode,
    example: PaymentMode.UPI,
    description: 'Actual payment method used to receive the money',
  })
  @IsEnum(PaymentMode)
  mode!: PaymentMode;

  @ApiPropertyOptional({
    example: 'UPI-TXN-12345',
    description: 'Optional payment reference or transaction ID',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;
}
