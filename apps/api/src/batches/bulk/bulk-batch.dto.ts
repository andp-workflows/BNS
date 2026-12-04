import { ApiProperty } from '@nestjs/swagger';
import { PackUnit } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const upperTrim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const CODE = /^[A-Z0-9][A-Z0-9-]{1,29}$/;
const CODE_MESSAGE = 'code must be 2-30 characters: A-Z, 0-9 and "-"';

export class CreateBulkBatchDto {
  @ApiProperty({
    example: 'HO2-26',
    description: 'Stored uppercase and trimmed',
  })
  @Transform(upperTrim)
  @IsString()
  @Matches(CODE, { message: CODE_MESSAGE })
  code!: string;

  @ApiProperty({ example: 'Hair Oil' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  formulationName!: string;

  @ApiProperty({ enum: PackUnit })
  @IsEnum(PackUnit)
  unit!: PackUnit;

  @ApiProperty({ example: 10000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  manufacturedQuantity!: number;

  @ApiProperty({ example: '2026-11-15' })
  @IsDateString()
  manufacturedAt!: string;

  @ApiProperty({ example: '2027-11-15' })
  @IsDateString()
  expiryDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdateBulkBatchDto {
  @IsOptional()
  @Transform(upperTrim)
  @IsString()
  @Matches(CODE, { message: CODE_MESSAGE })
  code?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  formulationName?: string;

  @IsOptional()
  @IsEnum(PackUnit)
  unit?: PackUnit;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  manufacturedQuantity?: number;

  @IsOptional()
  @IsDateString()
  manufacturedAt?: string;

  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class PackLineDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 40, description: 'Whole number of packs, 1 or more' })
  @IsInt()
  @Min(1)
  units!: number;
}

export class PackBulkBatchDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  packedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiProperty({ type: () => [PackLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PackLineDto)
  lines!: PackLineDto[];
}

export class BulkWastageDto {
  @ApiProperty({ example: 500 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  quantity!: number;

  @ApiProperty({ example: 'Spilled during transfer' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class ListBulkBatchesQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(['open', 'all'])
  status?: 'open' | 'all';
}
