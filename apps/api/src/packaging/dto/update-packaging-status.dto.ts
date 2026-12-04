import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PackagingStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsUUID,
  ValidateNested,
} from 'class-validator';

/** TASK-13 WP-A: one batch line of a packed order. */
export class PackLineDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty()
  @IsUUID()
  batchId!: string;

  @ApiProperty({ example: 2 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  quantity!: number;
}

export class UpdatePackagingStatusDto {
  @ApiProperty({
    example: 'PACKED',
    enum: PackagingStatus,
    description: 'New packaging status',
  })
  @IsEnum(PackagingStatus)
  @IsNotEmpty()
  status!: PackagingStatus;

  @ApiPropertyOptional({
    type: [PackLineDto],
    description:
      'Required for PACKED: product + batch + quantity packed. Per product the lines must add up to the ordered quantity; a product may be split across batches.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PackLineDto)
  lines?: PackLineDto[];
}
