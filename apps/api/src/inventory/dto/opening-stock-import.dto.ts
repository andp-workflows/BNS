import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/** TASK-13 WP-D: the uploaded template as text; confirm=false is a dry run. */
export class OpeningStockImportDto {
  @ApiProperty({ example: 'opening-stock-2026-12-01.csv' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  fileName!: string;

  @ApiProperty({
    description: 'CSV text: sku, batch_number, expiry_date, quantity, note',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500_000)
  csv!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  confirm?: boolean;
}
