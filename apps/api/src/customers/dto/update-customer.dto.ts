import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateCustomerDto {
  @ApiProperty({
    example: 'Rahul Sharma Updated',
    description: 'Updated customer full name',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerName?: string;

  @ApiProperty({
    example: '+91 98765 43210',
    description: 'Updated contact number as typed (any text up to 20 chars)',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiProperty({
    example: 'rahul.updated@example.com',
    description: 'Updated customer email address',
    required: false,
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({
    example: 'Pune, Maharashtra',
    description: 'Updated customer address',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @ApiProperty({
    example: 'Customer prefers UPI payments',
    description: 'Updated customer-specific notes',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiProperty({
    example: true,
    description: 'Activate or deactivate the customer',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({
    example: false,
    description: 'Set true to keep a phone that another customer already uses',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  confirmDifferentPerson?: boolean;

  @ApiProperty({
    example: false,
    description: 'Pays after the goods arrive; invoices say so',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  paysAfterDelivery?: boolean;
}
