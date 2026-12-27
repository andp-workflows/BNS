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

export const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export const SKU_PATTERN = /^[A-Z0-9-]{2,40}$/;

export class CreateProductDto {
  @ApiProperty({ example: 'BN-OIL-HAIR-0100ML' })
  @Transform(trimString)
  @IsString()
  @Matches(SKU_PATTERN, {
    message: 'sku must be 2-40 characters: A-Z, 0-9 and "-"',
  })
  sku!: string;

  @ApiProperty({ example: 'Hair Oil' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  productName!: string;

  @ApiProperty({ example: '100 ml' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  variantOrSize!: string;

  @ApiProperty({ example: 250 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  sellingPrice!: number;

  @ApiProperty({ required: false, example: 'Hair care' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ required: false, description: 'Shown on the product page' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  ingredients?: string;

  @ApiProperty({ required: false, description: 'Shown on the product page' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  howToUse?: string;

  @ApiProperty({
    required: false,
    example: 100,
    description: 'Pack weight; must be given together with packWeightUnit',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  packWeightValue?: number;

  @ApiProperty({ required: false, enum: PackUnit })
  @IsOptional()
  @IsEnum(PackUnit)
  packWeightUnit?: PackUnit;

  @ApiProperty({ required: false, enum: ProductApproval })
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
