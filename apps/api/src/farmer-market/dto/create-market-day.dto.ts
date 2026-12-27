import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class PickupPointInput {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Give the pickup point a name.' })
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  pickupTime?: string;

  /** "Car 1", "Car 2": made when it is new. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  car?: string;
}

export class CreateMarketDayDto {
  @ApiProperty({
    example: '2026-09-20',
    description: 'Date of the farmer market',
  })
  @IsDateString()
  marketDate!: string;

  @ApiProperty({
    example: 'Baner',
    description:
      'Where the market is held (made from the pickup points when left out)',
    required: false,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  venue?: string;

  @ApiProperty({ required: false, type: () => [PickupPointInput] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PickupPointInput)
  pickupPoints?: PickupPointInput[];
}
