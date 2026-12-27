import { ApiProperty } from '@nestjs/swagger';
import { FarmerMarketMovementType } from '@prisma/client';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateFarmerMarketMovementDto {
  @ApiProperty()
  @IsUUID()
  marketDayId!: string;

  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty()
  @IsUUID()
  batchId!: string;

  @ApiProperty({
    enum: FarmerMarketMovementType,
    example: FarmerMarketMovementType.GIFT,
  })
  @IsEnum(FarmerMarketMovementType)
  movementType!: FarmerMarketMovementType;

  @ApiProperty({ example: 2 })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  quantity!: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  note?: string;

  @ApiProperty({
    required: false,
    description: 'The car (first car when left out)',
  })
  @IsOptional()
  @IsUUID()
  routeId?: string;
}
