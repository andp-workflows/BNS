import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RawMaterialUnit } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateRawMaterialDto {
  @ApiProperty({ example: 'Coconut oil' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: RawMaterialUnit, example: 'KG' })
  @IsEnum(RawMaterialUnit)
  unit!: RawMaterialUnit;
}

/** Give materialId, or materialName (added when new, in the receipt's unit). */
export class ReceiveRawMaterialDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  materialId?: string;

  @ApiPropertyOptional({ example: 'Shea butter' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  materialName?: string;

  @ApiProperty({
    example: 25,
    description: 'Above 0. A minus quantity is a correction and needs a note.',
  })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @NotEquals(0)
  @Min(-9_999_999)
  @Max(9_999_999)
  quantity!: number;

  @ApiProperty({ enum: RawMaterialUnit })
  @IsEnum(RawMaterialUnit)
  unit!: RawMaterialUnit;

  @ApiPropertyOptional({ example: '2026-12-25', description: 'Default today' })
  @IsOptional()
  @Matches(DATE, { message: 'receivedOn must be a date like 2026-12-25' })
  receivedOn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  supplier?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ListReceiptsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  materialId?: string;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Matches(DATE, { message: 'from must be a date like 2026-12-25' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Inclusive' })
  @IsOptional()
  @Matches(DATE, { message: 'to must be a date like 2026-12-25' })
  to?: string;
}
