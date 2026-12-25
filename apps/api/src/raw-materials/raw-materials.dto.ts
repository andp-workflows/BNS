import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** R1: exactly one of batchId / bulkBatchId (checked in the service). */
export class CreateRawMaterialReferenceDto {
  @ApiPropertyOptional({ description: 'Stock lot (batch card)' })
  @IsOptional()
  @IsUUID()
  batchId?: string;

  @ApiPropertyOptional({ description: 'Bulk batch' })
  @IsOptional()
  @IsUUID()
  bulkBatchId?: string;

  @ApiProperty({ example: 'Coconut oil' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  materialName!: string;

  @ApiPropertyOptional({
    example: 2.5,
    description: 'A minus quantity is a correction and needs a note.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(-9_999_999)
  quantity?: number;

  @ApiPropertyOptional({ example: 'kg' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  unit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ListRawMaterialReferencesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  batchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  bulkBatchId?: string;

  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Inclusive' })
  @IsOptional()
  @IsDateString()
  to?: string;
}
