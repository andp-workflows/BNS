import { ApiProperty } from '@nestjs/swagger';
import { SalePaymentStatus, SaleSource } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsUUID, Min } from 'class-validator';

export class CreateSaleDto {
  @ApiProperty({
    enum: SaleSource,
    example: 'DIRECT',
  })
  @IsEnum(SaleSource)
  source!: SaleSource;

  @ApiProperty({
    example: '62b3dd17-ec17-4b93-8411-4455b0cef014',
    required: false,
  })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiProperty({
    required: false,
    description: 'Required for farmer market sales',
  })
  @IsOptional()
  @IsUUID()
  farmerMarketOrderId?: string;

  @ApiProperty({
    example: '93108a43-5d75-4a8f-a224-0ff9b721c3c8',
  })
  @IsUUID()
  productId!: string;

  @ApiProperty({
    required: false,
    description: 'Batch ID where applicable',
  })
  @IsOptional()
  @IsUUID()
  batchId?: string;

  @ApiProperty({
    example: 2,
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  quantity!: number;

  @ApiProperty({
    enum: SalePaymentStatus,
    example: 'PAID',
  })
  @IsEnum(SalePaymentStatus)
  paymentStatus!: SalePaymentStatus;

  @ApiProperty({
    example: 0,
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  pendingAmount?: number;

  @ApiProperty({
    required: false,
    description: 'Related stock movement ID where applicable',
  })
  @IsOptional()
  @IsUUID()
  stockMovementId?: string;
}
