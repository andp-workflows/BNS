import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, Matches } from 'class-validator';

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
  @IsString()
  @Matches(/^[0-9]{10}$/, {
    message: 'customerPhone must be a valid 10-digit phone number',
  })
  customerPhone?: string;
}
