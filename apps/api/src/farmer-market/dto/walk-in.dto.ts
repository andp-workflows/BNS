import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class WalkInLineDto {
  @IsUUID()
  productId!: string;

  @IsUUID()
  batchId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  quantity!: number;
}

export class WalkInPaymentDto {
  @ApiProperty({ enum: ['PAID', 'PENDING'] })
  @IsIn(['PAID', 'PENDING'])
  status!: 'PAID' | 'PENDING';

  @ApiProperty({ required: false, enum: ['CASH', 'UPI', 'HDFC'] })
  @IsOptional()
  @IsIn(['CASH', 'UPI', 'HDFC'])
  mode?: 'CASH' | 'UPI' | 'HDFC';

  @ApiProperty({
    required: false,
    description: 'Defaults to the full value when PENDING',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  pendingAmount?: number;
}

/** F6: one fast walk-in sale at the market (no QR). */
export class WalkInDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  customerPhone?: string;

  @ApiProperty({ type: () => [WalkInLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => WalkInLineDto)
  lines!: WalkInLineDto[];

  @ApiProperty({ type: () => WalkInPaymentDto })
  @ValidateNested()
  @Type(() => WalkInPaymentDto)
  payment!: WalkInPaymentDto;

  @ApiProperty({
    required: false,
    description: 'The car (first car when left out)',
  })
  @IsOptional()
  @IsUUID()
  routeId?: string;

  @IsOptional()
  @IsUUID()
  pickupPointId?: string;
}
