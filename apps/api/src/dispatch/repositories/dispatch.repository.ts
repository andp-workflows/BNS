import { Injectable } from '@nestjs/common';
import { DispatchStatus, OrderStatus } from '@prisma/client';

import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DispatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createDispatch(data: { orderId: string; notes?: string }) {
    return await this.prisma.dispatch.create({
      data: {
        orderId: data.orderId,
        notes: data.notes,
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
            payment: true,
            invoice: true,
          },
        },
      },
    });
  }

  async findAllDispatches() {
    return await this.prisma.dispatch.findMany({
      include: {
        order: {
          include: {
            customer: true,
            items: {
              include: {
                product: true,
              },
            },
            payment: true,
            invoice: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findDispatchById(id: string) {
    return await this.prisma.dispatch.findUnique({
      where: { id },
      include: {
        order: {
          include: {
            customer: true,
            items: {
              include: {
                product: true,
              },
            },
            payment: true,
            invoice: true,
            packaging: true,
          },
        },
      },
    });
  }

  async findDispatchByOrderId(orderId: string) {
    return await this.prisma.dispatch.findUnique({
      where: { orderId },
    });
  }

  async updateDispatchStatus(
    id: string,
    status: DispatchStatus,
    notes?: string,
  ) {
    return await this.prisma.dispatch.update({
      where: { id },
      data: {
        status,
        ...(notes !== undefined ? { notes: notes.trim() || null } : {}),
        ...(status === DispatchStatus.DISPATCHED
          ? { dispatchDate: new Date() }
          : {}),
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
            payment: true,
            invoice: true,
          },
        },
      },
    });
  }

  async findOrderForDispatch(orderId: string) {
    return this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        status: true,
        packaging: {
          select: {
            status: true,
          },
        },
      },
    });
  }

  /** The order follows its dispatch; the change goes into the order history (O5). */
  async updateRelatedOrderStatus(
    orderId: string,
    status: OrderStatus,
    audit?: { actorId: string; from: OrderStatus },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.update({
        where: { id: orderId },
        data: { status },
      });
      if (audit) {
        await AuditService.record(
          tx,
          audit.actorId,
          'order.status',
          'Order',
          orderId,
          { status: audit.from },
          { status },
        );
      }
      return order;
    });
  }
}
