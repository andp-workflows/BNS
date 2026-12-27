import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, IsUUID, Matches } from 'class-validator';

import { normalizePhone } from '../../customers/phone';

/** "+91 90000 00077" and "090000 00077" are the same number as "9000000077". */
export const cleanPhone = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? (normalizePhone(value) ?? value.trim()) : value;

enum FarmerMarketOrderTypeDto {
  PRE_ORDER = 'PRE_ORDER',
  WALK_IN = 'WALK_IN',
}

export class CreateFarmerMarketOrderDto {
  @ApiProperty({
    example: '8e67b432-05cc-487e-9c6f-af33a401ef9a',
    description: 'ID of the farmer market day',
  })
  @IsUUID()
  marketDayId!: string;

  @ApiProperty({
    enum: FarmerMarketOrderTypeDto,
    example: FarmerMarketOrderTypeDto.PRE_ORDER,
    description: 'Type of farmer market order',
  })
  @IsEnum(FarmerMarketOrderTypeDto)
  orderType!: FarmerMarketOrderTypeDto;

  @ApiProperty({
    example: 'Rahul Sharma',
    description: 'Customer name',
  })
  @IsString()
  customerName!: string;

  @ApiProperty({
    example: '9876543210',
    description: 'Customer phone number',
    required: false,
  })
  @IsOptional()
  @Transform(cleanPhone)
  @IsString()
  @Matches(/^[0-9]{10}$/, {
    message: 'Mobile number: customerPhone needs 10 digits, like 9876543210',
  })
  customerPhone?: string;

  @IsOptional()
  @IsUUID()
  pickupPointId?: string;
}
