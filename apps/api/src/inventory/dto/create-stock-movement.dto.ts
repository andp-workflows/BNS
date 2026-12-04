import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

import { StockMovementType } from '@prisma/client';

export class CreateStockMovementDto {
  @IsUUID()
  batchId!: string;

  @IsUUID()
  productId!: string;

  @IsEnum(StockMovementType)
  movementType!: StockMovementType;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  quantity!: number;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsUUID()
  customerId?: string;
}
