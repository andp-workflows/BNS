import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { cleanPhone } from './create-farmer-market-order.dto';
import { PickupPointInput } from './create-market-day.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class AddPickupPointDto extends PickupPointInput {
  @IsOptional()
  @IsUUID()
  routeId?: string;
}

export class UpdatePickupPointDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Give the pickup point a name.' })
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  pickupTime?: string;

  @IsOptional()
  @IsUUID()
  routeId?: string;
}

export class RouteNameDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Give the car a name.' })
  @MaxLength(40)
  name!: string;
}

export class MarketProductInput {
  @IsUUID()
  productId!: string;

  /** The most pre-orders to take for this market; empty = as many as there is stock. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  cap?: number | null;
}

export class MarketProductsDto {
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => MarketProductInput)
  items!: MarketProductInput[];
}

export class QuantityLineDto {
  @IsUUID()
  productId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive({ message: 'Quantity must be more than 0.' })
  quantity!: number;
}

export class PreOrderDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Write the customer’s name.' })
  @MaxLength(100)
  customerName!: string;

  @IsOptional()
  @Transform(cleanPhone)
  @Matches(/^([6-9]\d{9})?$/, {
    message: 'Mobile number: 10 digits, like 9876543210.',
  })
  customerPhone?: string;

  @IsOptional()
  @IsUUID()
  pickupPointId?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one product.' })
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => QuantityLineDto)
  items!: QuantityLineDto[];

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class CancelPreOrderDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class LoadCarDto {
  /** Load everything the pre-orders of this car still need. */
  @IsOptional()
  @IsBoolean()
  orders?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => QuantityLineDto)
  extras?: QuantityLineDto[];
}

export const HANDOVER_PAYMENTS = ['CASH', 'UPI', 'CARD', 'PAY_LATER'] as const;
export class HandOverDto {
  @IsIn(HANDOVER_PAYMENTS, {
    message: 'Choose how they pay: Cash, UPI, Card or Pay later.',
  })
  payment!: (typeof HANDOVER_PAYMENTS)[number];
}

export class PaymentReceivedDto {
  @IsOptional()
  @IsIn(['CASH', 'UPI', 'CARD'])
  mode?: 'CASH' | 'UPI' | 'CARD';
}

export class CountDto {
  @IsUUID()
  productId!: string;

  @IsUUID()
  batchId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'A count can’t be below 0.' })
  counted!: number;
}

export class CloseCarDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CountDto)
  counts!: CountDto[];

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;

  /** Uncollected pre-orders: back to stock, or onto the next planned market day. */
  @IsOptional()
  @IsIn(['RETURN', 'CARRY'])
  uncollected?: 'RETURN' | 'CARRY';
}

/** What the sheet says about one pre-order. */
export const PAPER_RESULTS = [
  'CASH',
  'UPI',
  'UPI_PENDING',
  'CARD',
  'PAY_LATER',
  'NOT_COLLECTED',
] as const;
export class PaperOrderDto {
  @IsUUID()
  id!: string;

  @IsIn(PAPER_RESULTS, { message: 'Choose what happened with each pre-order.' })
  result!: (typeof PAPER_RESULTS)[number];
}

export class PaperLineDto extends CountDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  sold!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  gift!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  sample!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  damage!: number;
}

export class PaperMoneyDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  cash!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  upi!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  card!: number;
}

/** TASK-29: one car's paper sheet, typed in after the market. */
export class PaperDto {
  @IsArray()
  @ArrayMaxSize(1000)
  @ArrayUnique((o: PaperOrderDto) => o.id)
  @ValidateNested({ each: true })
  @Type(() => PaperOrderDto)
  orders!: PaperOrderDto[];

  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique((l: PaperLineDto) => `${l.productId}|${l.batchId}`)
  @ValidateNested({ each: true })
  @Type(() => PaperLineDto)
  lines!: PaperLineDto[];

  /** Walk-in money only: a pre-order's own result says how it was paid. */
  @IsDefined()
  @ValidateNested()
  @Type(() => PaperMoneyDto)
  money!: PaperMoneyDto;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @IsIn(['RETURN', 'CARRY'])
  uncollected?: 'RETURN' | 'CARRY';
}

export class FormImportDto {
  /** JSON of FormMapping (multipart field). */
  @IsOptional()
  @IsString()
  @MaxLength(200_000)
  mapping?: string;

  @IsOptional()
  @IsString()
  confirm?: string;
}
