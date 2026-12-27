import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateCustomerDto {
  @ApiProperty({
    example: 'Rahul Sharma',
    description: 'Customer full name',
  })
  @IsString()
  @MaxLength(100)
  customerName!: string;

  @ApiProperty({
    example: '+91 98765 43210',
    description:
      'Customer contact number as typed (any text up to 20 chars). It is normalized separately.',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiProperty({
    example: 'rahul@example.com',
    description: 'Customer email address',
    required: false,
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({
    example: 'Pune, Maharashtra',
    description: 'Customer address',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @ApiProperty({
    example: 'Prefers UPI payments',
    description: 'Customer-specific notes',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiProperty({
    example: false,
    description:
      'Set true to create a separate person who shares the phone of an existing customer',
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
