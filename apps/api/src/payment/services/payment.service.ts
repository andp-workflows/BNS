import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';

import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { setShipping } from '../../orders/shipping';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { RecordPaymentDto } from '../dto/record-payment.dto';
import { DuesQueryDto } from '../dto/dues-query.dto';
import {
  PaymentRepository,
  paymentSnapshot,
} from '../repositories/payment.repository';
import { UpdatePaymentDto } from '../dto/update-payment.dto';
import { money, orderCollected, orderTotal } from '../dues';

type Actor = { id: string; role?: string };

@Injectable()
export class PaymentService {
  constructor(
    private readonly paymentRepository: PaymentRepository,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * TASK-27: "Record payment". Received: the amount is added to what was collected.
   * Not received yet: the amount and the way it is expected are kept, and stay DUE.
   * A shipping charge can be set in the same step. One transaction, audited.
   */
  async record(dto: RecordPaymentDto, actor?: Actor) {
    const id = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "public"."orders" WHERE id = ${dto.orderId} FOR UPDATE`;
      if (dto.shippingCharge !== undefined)
        await setShipping(tx, dto.orderId, dto.shippingCharge, {
          actorId: actor?.id,
          updateInvoice: dto.updateInvoice,
        });
      const order = await tx.order.findUnique({
        where: { id: dto.orderId },
        include: { items: true, payment: true },
      });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status === 'CANCELLED')
        throw new BadRequestException(
          'This order is cancelled, so it can’t take a payment.',
        );
      const before = order.payment;
      const collected = orderCollected(order);
      const due = money(orderTotal(order) - collected);
      if (due <= 0)
        throw new ConflictException('This order is already paid in full.');
      const amount = money(dto.amount ?? due);
      if (amount <= 0)
        throw new BadRequestException('Write an amount more than 0.');
      if (amount > due)
        throw new BadRequestException(
          `₹${amount} is more than the balance due, ₹${due}.`,
        );
      const waiting = Number(before?.pendingAmount ?? 0);
      const left = money(Math.max(0, Math.min(waiting, due) - amount));
      const data: Prisma.PaymentUncheckedUpdateInput = dto.received
        ? {
            mode: dto.mode ?? before?.pendingMode ?? 'UPI',
            amount: money(collected + amount),
            paymentDate: dto.paymentDate
              ? new Date(dto.paymentDate)
              : new Date(),
            reference: dto.reference?.trim() || null,
            pendingAmount: left || null,
            pendingMode: left ? before?.pendingMode : null,
          }
        : { pendingAmount: amount, pendingMode: dto.mode ?? null };
      const payment = await tx.payment.upsert({
        where: { orderId: order.id },
        create: {
          orderId: order.id,
          mode: 'PENDING',
          amount: 0,
          ...(data as Omit<
            Prisma.PaymentUncheckedCreateInput,
            'orderId' | 'mode' | 'amount'
          >),
        },
        update: data,
      });
      await AuditService.record(
        tx,
        actor?.id,
        before ? 'payment.update' : 'payment.create',
        'Payment',
        payment.id,
        before && paymentSnapshot(before),
        paymentSnapshot(payment),
      );
      return payment.id;
    });
    return this.getPaymentById(id);
  }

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
