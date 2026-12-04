import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateMarketDayDto {
  @ApiProperty({
    example: '2026-09-20',
    description: 'Date of the farmer market',
  })
  @IsDateString()
  marketDate!: string;

  @ApiProperty({
    example: 'Baner',
    description: 'Where the market is held (one day per date and venue)',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  venue!: string;
}
