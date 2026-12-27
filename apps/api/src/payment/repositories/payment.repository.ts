import { Injectable } from '@nestjs/common';
import { PaymentMode, Prisma } from '@prisma/client';

import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { DuesFilters, loadDues } from '../dues';

const PAYMENT_INCLUDE = {
  order: {
    include: {
      customer: true,
      items: { include: { product: true } },
    },
  },
} satisfies Prisma.PaymentInclude;

export const paymentSnapshot = (p: {
  mode: string;
  amount: Prisma.Decimal | number;
  pendingAmount?: Prisma.Decimal | null;
  pendingMode?: string | null;
  reference?: string | null;
}) => ({
  mode: p.mode,
  amount: Number(p.amount),
  // Only when there is something to say, so older entries read the same.
  ...(p.pendingAmount
    ? { expected: Number(p.pendingAmount), expectedMode: p.pendingMode }
    : {}),
  ...(p.reference ? { reference: p.reference } : {}),
});
const snapshot = paymentSnapshot;

@Injectable()
export class PaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createPayment(
    data: {
      orderId: string;
      mode: PaymentMode;
      amount: number;
      paymentDate?: Date;
    },
    actorId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.create({
        data: {
          orderId: data.orderId,
          mode: data.mode,
          amount: data.amount,
          paymentDate: data.paymentDate,
        },
        include: PAYMENT_INCLUDE,
      });
      await AuditService.record(
        tx,
        actorId,
        'payment.create',
        'Payment',
        payment.id,
        null,
        snapshot(payment),
      );
      return payment;
    });
  }

  async findOrderForPayment(orderId: string) {
    return this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        status: true,
        items: true,
        shippingCharge: true,
      },
    });
  }

  /** Collection history: audit entries for this payment, oldest first. */
  async findHistory(paymentId: string) {
    return this.prisma.auditLog.findMany({
      where: { entityType: 'Payment', entityId: paymentId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: { actor: { select: { id: true, fullName: true, role: true } } },
    });
  }

  async dues(filters: DuesFilters) {
    return loadDues(this.prisma, filters);
  }

  async findAllPayments() {
    return await this.prisma.payment.findMany({
      include: {
        order: {
          include: {
            customer: true,
            items: {
              include: {
                product: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findPaymentById(id: string) {
    return await this.prisma.payment.findUnique({
      where: {
        id,
      },
      include: {
        order: {
          include: {
            customer: true,
            items: {
              include: {
                product: true,
              },
            },
          },
        },
      },
    });
  }

  async findPaymentByOrderId(orderId: string) {
    return await this.prisma.payment.findUnique({
      where: {
        orderId,
      },
    });
  }

  async updatePayment(
    id: string,
    data: {
      mode: PaymentMode;
      amount: number;
      paymentDate?: Date;
    },
    actorId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.payment.findUniqueOrThrow({ where: { id } });
      const payment = await tx.payment.update({
        where: { id },
        data: {
          mode: data.mode,
          amount: data.amount,
          paymentDate: data.paymentDate,
        },
        include: PAYMENT_INCLUDE,
      });
      // A retry with the same values changes nothing and records nothing.
      await AuditService.record(
        tx,
        actorId,
        'payment.update',
        'Payment',
        id,
        snapshot(before),
        snapshot(payment),
      );
      return payment;
    });
  }
}
