import { IsNumber, Min } from 'class-validator';

export class PackBatchProductionDto {
  @IsNumber()
  @Min(0.01)
  packedQuantity!: number;
}
