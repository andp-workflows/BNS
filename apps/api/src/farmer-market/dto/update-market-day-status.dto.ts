import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

enum MarketDayStatusDto {
  DRAFT = 'DRAFT',
  LOCKED = 'LOCKED',
  CLOSED = 'CLOSED',
}

export class UpdateMarketDayStatusDto {
  @ApiProperty({
    enum: MarketDayStatusDto,
    example: MarketDayStatusDto.LOCKED,
    description: 'New status of the farmer market day',
  })
  @IsEnum(MarketDayStatusDto)
  status!: MarketDayStatusDto;

  @ApiProperty({
    required: false,
    description:
      'Required when the Owner closes a day with unaccounted stock; stored in the activity log',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
