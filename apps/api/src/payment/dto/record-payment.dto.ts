import { PaymentMode } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** The ways money arrives. HDFC is the card machine ("Card" on screen). */
export const RECEIVED_MODES = ['UPI', 'BANK_TRANSFER', 'HDFC', 'CASH'] as const;

export class RecordPaymentDto {
  @IsUUID()
  orderId!: string;

  /** true = the money is here; false = not received yet, it stays due. */
  @IsBoolean()
  received!: boolean;

  /** The balance due when left out. */
  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Write the amount in rupees, like 250 or 250.50.' },
  )
  @Min(0.01, { message: 'Write an amount more than 0.' })
  amount?: number;

  /** Not received yet: how it is expected; empty = pay later. */
  @IsOptional()
  @IsIn(RECEIVED_MODES, {
    message: 'Choose UPI, Bank transfer, Card or Cash.',
  })
  mode?: PaymentMode;

  @IsOptional()
  @IsDateString()
  paymentDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;

  @IsOptional()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Write the shipping charge in rupees, like 80.' },
  )
  @Min(0)
  @Max(100000)
  shippingCharge?: number;

  /** Yes to "Update the invoice?" when the order already has one. */
  @IsOptional()
  @IsBoolean()
  updateInvoice?: boolean;
}
