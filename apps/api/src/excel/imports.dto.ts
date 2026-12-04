import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/** Multipart text fields of an upload (TASK-21 WP-D). */
export class ImportRunDto {
  @ApiPropertyOptional({
    description: '"true" imports; anything else is a dry run',
  })
  @IsOptional()
  confirm?: string | boolean;

  @ApiPropertyOptional({
    description: 'Pre-orders only: the market day (DRAFT)',
  })
  @IsOptional()
  @IsUUID()
  marketDayId?: string;
}

export class ImportErrorDto {
  @IsInt()
  row!: number;

  @IsString()
  @MaxLength(100)
  column!: string;

  @IsString()
  @MaxLength(500)
  message!: string;
}

export class ImportErrorsDto {
  @IsArray()
  @ArrayMaxSize(20000)
  @ValidateNested({ each: true })
  @Type(() => ImportErrorDto)
  errors!: ImportErrorDto[];
}
