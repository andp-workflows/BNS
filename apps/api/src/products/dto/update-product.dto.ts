import { ApiProperty } from '@nestjs/swagger';
import { PackUnit, ProductApproval } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

import { SKU_PATTERN, trimString } from './create-product.dto';

export class UpdateProductDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @Matches(SKU_PATTERN, {
    message: 'sku must be 2-40 characters: A-Z, 0-9 and "-"',
  })
  sku?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  productName?: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  variantOrSize?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  sellingPrice?: number;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  ingredients?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  howToUse?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  packWeightValue?: number;

  @IsOptional()
  @IsEnum(PackUnit)
  packWeightUnit?: PackUnit;

  @IsOptional()
  @IsEnum(ProductApproval)
  approvalStatus?: ProductApproval;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isWebsiteAvailable?: boolean;
}
