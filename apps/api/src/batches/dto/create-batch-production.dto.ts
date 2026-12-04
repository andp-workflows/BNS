import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateBatchProductionDto {
  @IsNumber()
  @Min(0.01)
  manufacturedQuantity!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
