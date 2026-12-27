import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsPositive,
  IsUUID,
} from 'class-validator';

export class CreateMarketStockDto {
  @ApiProperty({
    example: 'cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8',
    description: 'ID of the farmer market day',
  })
  @IsUUID()
  marketDayId!: string;

  @ApiProperty({
    example: '93108a43-5d75-4a8f-a224-0ff9b721c3c8',
    description: 'ID of the product',
  })
  @IsUUID()
  productId!: string;

  @ApiProperty({
    example: '8e67b432-05cc-487e-9c6f-af33a401ef9a',
    description: 'ID of the batch sent to the market',
  })
  @IsUUID()
  batchId!: string;

  @ApiProperty({
    example: 50,
    description: 'Quantity of stock sent to the farmer market',
  })
  @IsNumber()
  @IsPositive()
  quantitySent!: number;

  @ApiProperty({
    required: false,
    description: 'The car (first car when left out)',
  })
  @IsOptional()
  @IsUUID()
  routeId?: string;

  @ApiProperty({ required: false, enum: ['ORDER', 'EXTRA'] })
  @IsOptional()
  @IsIn(['ORDER', 'EXTRA'])
  crate?: 'ORDER' | 'EXTRA';
}
