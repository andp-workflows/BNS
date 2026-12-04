import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

/** TASK-13 WP-D: Owner settings. An empty string clears a business line. */
export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: 'Bhini Naturals' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  businessName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  businessAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Matches(/^[0-9+()\-\s]*$/, {
    message: 'Phone may contain digits, spaces, +, - and brackets',
  })
  businessPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((o: UpdateSettingsDto) => o.businessEmail !== '')
  @IsEmail()
  @MaxLength(120)
  businessEmail?: string;

  @ApiPropertyOptional({ example: '27ABCDE1234F1Z5' })
  @IsOptional()
  @IsString()
  @Matches(/^([0-9A-Z]{15})?$/, {
    message: 'GSTIN must be 15 capital letters or digits',
  })
  businessGstin?: string;

  @ApiPropertyOptional({
    example: 10,
    description: 'Low stock: a batch at or below this many units',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  lowStockThreshold?: number;
}
