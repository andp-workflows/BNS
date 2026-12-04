import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { AuditService } from '../../audit/audit.service';
import { dateRange } from '../../common/date-range';
import { PrismaService } from '../../prisma/prisma.service';

const INVOICE_INCLUDE = {
  order: {
    include: {
      customer: true,
      items: {
        include: {
          product: true,
        },
      },
      payment: true,
    },
  },
} satisfies Prisma.InvoiceInclude;

@Injectable()
export class InvoiceRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * I1: INV-YYYY-NNNN, NNNN = max existing number for that year + 1, read and
   * written in one transaction. A parallel create may take the same number; the
   * unique index then raises P2002 and the caller retries.
   */
  async createInvoice(data: {
    orderId: string;
    year: number;
    invoiceDate: Date;
    actorId?: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const prefix = `INV-${data.year}-`;
      const [{ max }] = await tx.$queryRaw<{ max: number | null }[]>`
        SELECT max(split_part("invoiceNumber", '-', 3)::int) AS max
        FROM "public"."invoices"
        WHERE "invoiceNumber" LIKE ${`${prefix}%`}`;
      const invoiceNumber = `${prefix}${String((max ?? 0) + 1).padStart(4, '0')}`;
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          orderId: data.orderId,
          invoiceDate: data.invoiceDate,
        },
        include: INVOICE_INCLUDE,
      });
      await AuditService.record(
        tx,
        data.actorId,
        'invoice.create',
        'Invoice',
        invoice.id,
        null,
        { invoiceNumber, orderId: data.orderId },
      );
      return invoice;
    });
  }

  async findAllInvoices(filters: { from?: string; to?: string } = {}) {
    const invoiceDate = dateRange(filters.from, filters.to);
    return await this.prisma.invoice.findMany({
      where: invoiceDate ? { invoiceDate } : {},
      include: INVOICE_INCLUDE,
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findInvoiceById(id: string) {
    return await this.prisma.invoice.findUnique({
      where: { id },
      include: INVOICE_INCLUDE,
    });
  }

  async findInvoiceByOrderId(orderId: string) {
    return await this.prisma.invoice.findUnique({
      where: { orderId },
    });
  }

  async findOrderForInvoice(orderId: string) {
    return await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        payment: true,
      },
    });
  }
}
