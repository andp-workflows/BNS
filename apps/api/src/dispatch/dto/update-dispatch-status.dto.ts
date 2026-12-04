import { ApiProperty } from '@nestjs/swagger';
import { DispatchStatus } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateDispatchStatusDto {
  @ApiProperty({
    example: 'READY',
    enum: DispatchStatus,
    description: 'New dispatch status',
  })
  @IsEnum(DispatchStatus)
  @IsNotEmpty()
  status!: DispatchStatus;

  @ApiProperty({
    required: false,
    example: 'Handed to courier',
    description: 'D1: dispatch notes (optional; replaces the current notes)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
