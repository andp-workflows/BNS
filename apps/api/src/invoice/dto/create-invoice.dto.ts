import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class CreateInvoiceDto {
  @ApiProperty({
    example: '62b3dd17-ec17-4b93-8411-4455b0cef014',
    description: 'Order ID for which invoice will be generated',
  })
  @IsUUID()
  @IsNotEmpty()
  orderId!: string;
}
