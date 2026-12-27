import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import { money, orderCollected, orderTotal } from '../payment/dues';

/**
 * TASK-27: the shipping charge lives once, on the order. It is part of the total everywhere
 * (payment/dues.ts). An order with an invoice needs a yes to "Update the invoice?": the invoice
 * keeps its number and is made again from the order.
 */
export async function setShipping(
  tx: Prisma.TransactionClient,
  orderId: string,
  amount: number,
  opts: { actorId?: string; updateInvoice?: boolean },
) {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: { items: true, payment: true, invoice: true },
  });
  if (!order) throw new NotFoundException('Order not found');
  const before = Number(order.shippingCharge);
  const after = money(amount);
  if (before === after) return;
  if (order.status === 'CANCELLED')
    throw new BadRequestException(
      'This order is cancelled, so its shipping can’t change.',
    );
  if (order.invoice && !opts.updateInvoice)
    throw new ConflictException(
      `This order already has invoice ${order.invoice.invoiceNumber}. Update the invoice?`,
    );
  const total = orderTotal({ ...order, shippingCharge: after });
  if (total < orderCollected(order))
    throw new BadRequestException(
      `₹${orderCollected(order)} was already received, more than the new total of ₹${total}. Correct the payment first.`,
    );
  await tx.order.update({
    where: { id: orderId },
    data: { shippingCharge: after },
  });
  await AuditService.record(
    tx,
    opts.actorId,
    'order.shipping',
    'Order',
    orderId,
    { shippingCharge: before, total: orderTotal(order) },
    { shippingCharge: after, total },
  );
  if (order.invoice)
    await AuditService.record(
      tx,
      opts.actorId,
      'invoice.update',
      'Invoice',
      order.invoice.id,
      { total: orderTotal(order) },
      { total, invoiceNumber: order.invoice.invoiceNumber },
    );
}
