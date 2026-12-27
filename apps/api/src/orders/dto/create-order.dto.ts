import { ApiHideProperty, ApiProperty } from '@nestjs/swagger';
import { OrderStatus, OrderType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmpty,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateOrderItemDto {
  @ApiProperty({
    example: 'product-uuid-here',
    description: 'Product ID',
  })
  @IsUUID()
  @IsNotEmpty()
  productId!: string;

  @ApiProperty({
    example: 2,
    description: 'Quantity ordered',
  })
  @IsInt()
  @Min(1)
  quantity!: number;

  /** O2: the price always comes from Product Master sellingPrice. */
  @ApiHideProperty()
  @IsEmpty({ message: 'price comes from Product Master' })
  unitPrice?: never;
}

export class CreateOrderDto {
  @ApiProperty({
    example: '974e17b0-7c68-4ac1-ba1d-d5e3ef31bd54',
    description: 'Customer ID',
  })
  @IsUUID()
  @IsNotEmpty()
  customerId!: string;

  @ApiProperty({
    example: 'DIRECT',
    enum: OrderType,
    description: 'Order source/type',
  })
  @IsEnum(OrderType)
  orderType!: OrderType;

  @ApiProperty({
    example: 'Customer requested delivery by Friday',
    required: false,
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({
    example: 'PENDING',
    enum: OrderStatus,
    required: false,
  })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  /** "Save and confirm": most orders arrive on WhatsApp, already agreed. */
  @ApiProperty({ required: false, example: true })
  @IsOptional()
  @IsBoolean()
  confirm?: boolean;

  @ApiProperty({ required: false, example: 80, description: 'Shipping (₹)' })
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Write the shipping charge in rupees, like 80.' },
  )
  @Min(0)
  @Max(100000)
  shippingCharge?: number;

  @ApiProperty({
    type: () => [CreateOrderItemDto],
    description: 'Products included in the order (price from Product Master)',
  })
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];
}

export class ShippingDto {
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Write the shipping charge in rupees, like 80.' },
  )
  @Min(0)
  @Max(100000)
  amount!: number;

  /** Yes to "Update the invoice?" when the order already has one. */
  @IsOptional()
  @IsBoolean()
  updateInvoice?: boolean;
}
