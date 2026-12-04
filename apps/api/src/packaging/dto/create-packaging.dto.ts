import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class CreatePackagingDto {
  @ApiProperty({
    example: '62b3dd17-ec17-4b93-8411-4455b0cef014',
    description: 'Order ID for which packaging is being created',
  })
  @IsUUID()
  @IsNotEmpty()
  orderId!: string;

  @ApiProperty({
    example: 'Ready for final packing',
    required: false,
    description: 'Optional packaging notes',
  })
  @IsOptional()
  @IsString()
  notes?: string;
}
