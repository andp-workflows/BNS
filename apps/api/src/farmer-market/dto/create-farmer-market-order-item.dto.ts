import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsPositive, IsUUID } from 'class-validator';

export class CreateFarmerMarketOrderItemDto {
  @ApiProperty({
    example: '1d36b133-9aaf-4639-b5c5-b05a735ef76e',
    description: 'ID of the farmer market order',
  })
  @IsUUID()
  orderId!: string;

  @ApiProperty({
    example: '93108a43-5d75-4a8f-a224-0ff9b721c3c8',
    description: 'ID of the product',
  })
  @IsUUID()
  productId!: string;

  @ApiProperty({
    example: 10,
    description: 'Quantity of the product ordered',
  })
  @IsNumber()
  @IsPositive()
  quantity!: number;
}
