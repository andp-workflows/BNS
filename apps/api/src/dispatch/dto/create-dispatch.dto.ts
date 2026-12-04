import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsUUID, IsString } from 'class-validator';

export class CreateDispatchDto {
  @ApiProperty({
    example: '62b3dd17-ec17-4b93-8411-4455b0cef014',
    description: 'Order ID for which dispatch is being created',
  })
  @IsUUID()
  @IsNotEmpty()
  orderId!: string;

  @ApiProperty({
    example: 'Ready for courier pickup',
    required: false,
    description: 'Optional dispatch notes',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
