import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CreatePaymentDto } from '../dto/create-payment.dto';
import { DuesQueryDto } from '../dto/dues-query.dto';
import { PaymentRepository } from '../repositories/payment.repository';
import { UpdatePaymentDto } from '../dto/update-payment.dto';
import { money, orderTotal } from '../dues';

type Actor = { id: string; role?: string };

@Injectable()
export class PaymentService {
  constructor(private readonly paymentRepository: PaymentRepository) {}

  /** P3: order exists and is not CANCELLED; amount ≤ order total; PENDING ⇒ 0. */
  async createPayment(dto: CreatePaymentDto, actor?: Actor) {
    const order = await this.paymentRepository.findOrderForPayment(dto.orderId);
    if (!order) throw new BadRequestException('Order not found');
    if (order.status === 'CANCELLED') {
      throw new BadRequestException(
        'Cannot take a payment on a CANCELLED order',
      );
    }

    const existingPayment = await this.paymentRepository.findPaymentByOrderId(
      dto.orderId,
    );

    if (existingPayment) {
      throw new ConflictException('Payment already exists for this order');
    }

    this.checkAmount(dto.mode, dto.amount, orderTotal(order));

    return await this.paymentRepository.createPayment(
      {
        orderId: dto.orderId,
        mode: dto.mode,
        amount: dto.amount,
        paymentDate: dto.paymentDate ? new Date(dto.paymentDate) : undefined,
      },
      actor?.id,
    );
  }

  async getAllPayments() {
    return await this.paymentRepository.findAllPayments();
  }

  async getPaymentById(id: string) {
    const payment = await this.paymentRepository.findPaymentById(id);

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    return payment;
  }

  /**
   * P3: `amount` is the CUMULATIVE collected amount (absolute, so a retry is safe).
   * Overpayment → 400; lowering it (a correction) → Owner only. Audited.
   */
  async updatePayment(id: string, dto: UpdatePaymentDto, actor?: Actor) {
    const payment = await this.paymentRepository.findPaymentById(id);

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    const mode = dto.mode ?? payment.mode;
    const amount = dto.amount ?? Number(payment.amount);
    this.checkAmount(mode, amount, orderTotal(payment.order));

    if (amount < Number(payment.amount) && actor?.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Only the Owner can lower the collected amount (a correction)',
      );
    }

    return await this.paymentRepository.updatePayment(
      id,
      { mode, amount, paymentDate: dto.paymentDate },
      actor?.id,
    );
  }

  /** P3: collection history = the audit entries for this payment. */
  async getHistory(id: string) {
    await this.getPaymentById(id);
    return this.paymentRepository.findHistory(id);
  }

  async getDues(query: DuesQueryDto) {
    return this.paymentRepository.dues(query);
  }

  private checkAmount(mode: string, amount: number, total: number) {
    if (mode === 'PENDING' && amount !== 0) {
      throw new BadRequestException(
        'A PENDING payment records nothing collected: amount must be 0',
      );
    }
    if (money(amount) > total) {
      throw new BadRequestException(
        `Amount ${money(amount)} is more than the order total ${total}`,
      );
    }
  }
}
