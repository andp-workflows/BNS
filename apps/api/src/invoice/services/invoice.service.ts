import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { CreateInvoiceDto } from '../dto/create-invoice.dto';
import { InvoiceRepository } from '../repositories/invoice.repository';

/** I2: an invoice is raised once the order is confirmed (or already shipped). */
const INVOICEABLE = ['CONFIRMED', 'DISPATCHED', 'DELIVERED'];
const MAX_ATTEMPTS = 4; // first try + 3 retries on a number collision

/** Calendar year in India (Asia/Kolkata). */
const istYear = (d: Date) =>
  Number(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
    }).format(d),
  );

@Injectable()
export class InvoiceService {
  /** Clock, replaceable in tests (year rollover). */
  now = () => new Date();

  constructor(private readonly invoiceRepository: InvoiceRepository) {}

  async createInvoice(dto: CreateInvoiceDto, actorId?: string) {
    const existingInvoice = await this.invoiceRepository.findInvoiceByOrderId(
      dto.orderId,
    );

    if (existingInvoice) {
      throw new ConflictException('Invoice already exists for this order');
    }

    const order = await this.invoiceRepository.findOrderForInvoice(dto.orderId);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (!INVOICEABLE.includes(order.status)) {
      throw new BadRequestException(
        'Invoice can only be created for a CONFIRMED, DISPATCHED or DELIVERED order',
      );
    }

    if (!order.payment) {
      throw new BadRequestException(
        'Payment is required before creating an invoice',
      );
    }

    if (Number(order.payment.amount) <= 0) {
      throw new BadRequestException(
        'Invoice cannot be created for a zero or negative payment amount',
      );
    }

    const invoiceDate = this.now();
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.invoiceRepository.createInvoice({
          orderId: dto.orderId,
          year: istYear(invoiceDate),
          invoiceDate,
          actorId,
        });
      } catch (e) {
        if (
          !(e instanceof Prisma.PrismaClientKnownRequestError) ||
          e.code !== 'P2002'
        ) {
          throw e;
        }
        const target = JSON.stringify(e.meta?.target ?? '');
        if (target.includes('orderId')) {
          throw new ConflictException('Invoice already exists for this order');
        }
        if (attempt >= MAX_ATTEMPTS) {
          throw new ConflictException(
            'Could not allocate an invoice number, please try again',
          );
        }
      }
    }
  }

  async getAllInvoices(filters: { from?: string; to?: string } = {}) {
    return await this.invoiceRepository.findAllInvoices(filters);
  }

  async getInvoiceById(id: string) {
    const invoice = await this.invoiceRepository.findInvoiceById(id);

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    return invoice;
  }
}
