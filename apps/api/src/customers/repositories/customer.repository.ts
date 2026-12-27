import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { loadDues } from '../../payment/dues';

const CUSTOMER_AUDIT_FIELDS = [
  'customerName',
  'phone',
  'email',
  'address',
  'notes',
  'isActive',
  'mergedIntoId',
];

@Injectable()
export class CustomerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createCustomer(data: {
    customerName: string;
    phone?: string | null;
    phoneNormalized?: string | null;
    email?: string;
    address?: string;
    paysAfterDelivery?: boolean;
    notes?: string | null;
    createdById?: string | null;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: {
          customerName: data.customerName,
          phone: data.phone ?? null,
          phoneNormalized: data.phoneNormalized ?? null,
          email: data.email,
          address: data.address,
          paysAfterDelivery: data.paysAfterDelivery,
          notes: data.notes ?? null,
          createdById: data.createdById ?? null,
        },
      });
      await AuditService.record(
        tx,
        data.createdById,
        'customer.create',
        'Customer',
        customer.id,
        null,
        customer,
        CUSTOMER_AUDIT_FIELDS,
      );
      return customer;
    });
  }

  async findAllCustomers() {
    return this.prisma.customer.findMany({
      where: { mergedIntoId: null },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /** Paginated list. q matches name (case-insensitive), phone digits, or email. Merged customers excluded. */
  async listCustomers(params: { q?: string; page: number; pageSize: number }) {
    const q = params.q?.trim();
    const digits = q?.replace(/\D/g, '') ?? '';
    const or: Prisma.CustomerWhereInput[] = [];

    if (q) {
      or.push({ customerName: { contains: q, mode: 'insensitive' } });
      or.push({ email: { contains: q, mode: 'insensitive' } });
      or.push({ phone: { contains: q, mode: 'insensitive' } });
      if (digits.length >= 3) {
        or.push({ phoneNormalized: { contains: digits } });
      }
    }

    const where: Prisma.CustomerWhereInput = {
      mergedIntoId: null,
      ...(or.length ? { OR: or } : {}),
    };

    const [total, items] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({
        where,
        orderBy: [{ customerName: 'asc' }, { createdAt: 'asc' }],
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
      }),
    ]);

    return { total, items };
  }

  /** Last activity for a page of customers (dues come from payment/dues.ts). */
  async listActivity(ids: string[]) {
    if (!ids.length) {
      return {
        lastOrder: [],
        lastMarket: [],
        lastHistorical: [],
      };
    }

    const [lastOrder, lastMarket, lastHistorical] = await Promise.all([
      this.prisma.order.groupBy({
        by: ['customerId'],
        where: { customerId: { in: ids } },
        _max: { createdAt: true },
      }),
      this.prisma.farmerMarketOrder.groupBy({
        by: ['customerId'],
        where: { customerId: { in: ids } },
        _max: { createdAt: true },
      }),
      this.prisma.historicalOrder.groupBy({
        by: ['customerId'],
        where: { customerId: { in: ids } },
        _max: { marketDate: true },
      }),
    ]);

    return { lastOrder, lastMarket, lastHistorical };
  }

  async findCustomerById(id: string) {
    return this.prisma.customer.findUnique({
      where: {
        id,
      },
    });
  }

  async findActiveByPhoneNormalized(
    phoneNormalized: string,
    excludeId?: string,
  ) {
    return this.prisma.customer.findMany({
      where: {
        phoneNormalized,
        mergedIntoId: null,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true, customerName: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findOtherUnmergedCustomers(excludeId: string) {
    return this.prisma.customer.findMany({
      where: { mergedIntoId: null, isActive: true, id: { not: excludeId } },
      select: {
        id: true,
        customerName: true,
        phone: true,
        phoneNormalized: true,
        createdAt: true,
      },
    });
  }

  async searchCustomers(search: string) {
    return this.prisma.customer.findMany({
      where: {
        mergedIntoId: null,
        OR: [
          {
            customerName: {
              contains: search,
              mode: 'insensitive',
            },
          },
          {
            phone: {
              contains: search,
              mode: 'insensitive',
            },
          },
          {
            email: {
              contains: search,
              mode: 'insensitive',
            },
          },
        ],
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async updateCustomer(
    id: string,
    data: {
      customerName?: string;
      phone?: string | null;
      phoneNormalized?: string | null;
      email?: string;
      address?: string;
      notes?: string | null;
      isActive?: boolean;
      paysAfterDelivery?: boolean;
      updatedById?: string | null;
    },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.customer.findUniqueOrThrow({ where: { id } });
      const customer = await tx.customer.update({ where: { id }, data });
      await AuditService.record(
        tx,
        data.updatedById,
        'customer.update',
        'Customer',
        id,
        before,
        customer,
        CUSTOMER_AUDIT_FIELDS,
      );
      return customer;
    });
  }

  /** Move every link from source to target in one transaction. */
  async mergeCustomers(targetId: string, sourceId: string, actorId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const [target, source] = await Promise.all([
        tx.customer.findUniqueOrThrow({ where: { id: targetId } }),
        tx.customer.findUniqueOrThrow({ where: { id: sourceId } }),
      ]);

      const moved = {
        orders: (
          await tx.order.updateMany({
            where: { customerId: sourceId },
            data: { customerId: targetId },
          })
        ).count,
        farmerMarketOrders: (
          await tx.farmerMarketOrder.updateMany({
            where: { customerId: sourceId },
            data: { customerId: targetId },
          })
        ).count,
        stockMovements: (
          await tx.stockMovement.updateMany({
            where: { customerId: sourceId },
            data: { customerId: targetId },
          })
        ).count,
        historicalOrders: (
          await tx.historicalOrder.updateMany({
            where: { customerId: sourceId },
            data: { customerId: targetId },
          })
        ).count,
      };

      const copy: Prisma.CustomerUpdateInput = {};
      if (!target.phone && source.phone) {
        copy.phone = source.phone;
        copy.phoneNormalized = source.phoneNormalized;
      }
      if (!target.email && source.email) copy.email = source.email;
      if (!target.address && source.address) copy.address = source.address;

      const updatedTarget = await tx.customer.update({
        where: { id: targetId },
        data: copy,
      });

      await tx.customer.update({
        where: { id: sourceId },
        data: { isActive: false, mergedInto: { connect: { id: targetId } } },
      });

      // Logged on both sides so either profile shows the merge.
      await AuditService.record(
        tx,
        actorId,
        'customer.merge',
        'Customer',
        targetId,
        null,
        {
          mergedFromId: sourceId,
          mergedFromName: source.customerName,
          movedOrders: moved.orders,
          movedMarketOrders: moved.farmerMarketOrders,
          movedStockMovements: moved.stockMovements,
          movedHistoricalOrders: moved.historicalOrders,
          ...copy,
        },
      );
      await AuditService.record(
        tx,
        actorId,
        'customer.merged-into',
        'Customer',
        sourceId,
        { isActive: source.isActive, mergedIntoId: source.mergedIntoId },
        { isActive: false, mergedIntoId: targetId },
      );

      return { customer: updatedTarget, moved };
    });
  }

  async findProfileData(id: string) {
    const [liveOrders, marketPurchases, giftsAndSamples, historicalOrders] =
      await Promise.all([
        this.prisma.order.findMany({
          where: { customerId: id },
          orderBy: { createdAt: 'desc' },
          include: {
            items: { include: { product: true } },
            payment: true,
          },
        }),
        this.prisma.farmerMarketOrder.findMany({
          where: { customerId: id },
          orderBy: { createdAt: 'desc' },
          include: {
            items: { include: { product: true } },
            marketDay: true,
          },
        }),
        this.prisma.stockMovement.findMany({
          where: {
            customerId: id,
            movementType: { in: ['GIFT', 'SAMPLE'] },
          },
          orderBy: { createdAt: 'desc' },
          include: { product: true },
        }),
        this.prisma.historicalOrder.findMany({
          where: { customerId: id },
          orderBy: [{ marketDate: 'desc' }, { sourceRef: 'asc' }],
          include: { lines: true },
        }),
      ]);

    return { liveOrders, marketPurchases, giftsAndSamples, historicalOrders };
  }

  /** TASK-08 P1: the one dues rule (orders + market sales), for these customers. */
  async dues(customerIds: string[]) {
    return loadDues(this.prisma, { customerIds });
  }

  async findCustomerHistory(id: string) {
    return this.prisma.customer.findUnique({
      where: { id },
      include: {
        orders: {
          orderBy: {
            createdAt: 'desc',
          },
          include: {
            items: {
              include: {
                product: true,
              },
            },
            payment: true,
          },
        },
      },
    });
  }
}
