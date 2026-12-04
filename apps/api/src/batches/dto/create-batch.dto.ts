import { IsDateString, IsNumber, IsString, Min, IsUUID } from 'class-validator';

export class CreateBatchDto {
  @IsUUID()
  productId!: string;

  @IsString()
  batchNumber!: string;

  @IsDateString()
  expiryDate!: string;

  @IsNumber()
  @Min(0)
  plannedQuantity!: number;

  @IsUUID()
  batchOwnerId!: string;
}
