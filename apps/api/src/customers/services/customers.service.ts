import { orderTotal } from '../../payment/dues';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { CreateCustomerDto } from '../dto/create-customer.dto';
import { ListCustomersQueryDto } from '../dto/list-customers-query.dto';
import { UpdateCustomerDto } from '../dto/update-customer.dto';
import { appendNote, nameKey, namesMatch, sharesPhoneNote } from '../match';
import { displayPhone, normalizePhone } from '../phone';
import { CustomerRepository } from '../repositories/customer.repository';

const money = (value: Prisma.Decimal | number | null | undefined) =>
  Math.round(Number(value ?? 0) * 100) / 100;

@Injectable()
export class CustomersService {
  constructor(private readonly customerRepository: CustomerRepository) {}

  private phoneConflict(existing: { id: string; customerName: string }[]) {
    return new ConflictException({
      message: `A customer with this phone already exists: ${existing
        .map((c) => `${c.customerName} (${c.id})`)
        .join(', ')}`,
      details: {
        code: 'PHONE_EXISTS',
        existingCustomers: existing.map((c) => ({
          id: c.id,
          customerName: c.customerName,
        })),
      },
    });
  }

  async createCustomer(dto: CreateCustomerDto, userId?: string) {
    const phone = displayPhone(dto.phone);
    const phoneNormalized = normalizePhone(dto.phone);
    let notes = dto.notes ?? null;

    if (phoneNormalized) {
      const existing =
        await this.customerRepository.findActiveByPhoneNormalized(
          phoneNormalized,
        );
      if (existing.length) {
        if (!dto.confirmDifferentPerson) {
          throw this.phoneConflict(existing);
        }
        notes = appendNote(notes, sharesPhoneNote(existing[0].id));
      }
    }

    return this.customerRepository.createCustomer({
      customerName: dto.customerName,
      phone,
      phoneNormalized,
      email: dto.email,
      address: dto.address,
      paysAfterDelivery: dto.paysAfterDelivery,
      notes,
      createdById: userId ?? null,
    });
  }

  async getAllCustomers() {
    return this.customerRepository.findAllCustomers();
  }

  async listCustomers(query: ListCustomersQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const { total, items } = await this.customerRepository.listCustomers({
      q: query.q,
      page,
      pageSize,
    });

    const activity = await this.customerRepository.listActivity(
      items.map((c) => c.id),
    );

    const latest = new Map<string, Date>();
    const bump = (id: string | null, date: Date | null | undefined) => {
      if (!id || !date) return;
      const current = latest.get(id);
      if (!current || current < date) latest.set(id, date);
    };
    activity.lastOrder.forEach((r) => bump(r.customerId, r._max.createdAt));
    activity.lastMarket.forEach((r) => bump(r.customerId, r._max.createdAt));
    activity.lastHistorical.forEach((r) =>
      bump(r.customerId, r._max.marketDate),
    );

    // TASK-08 P1: one dues rule (payment/dues.ts).
    const dues = new Map<string, number>();
    (await this.customerRepository.dues(items.map((c) => c.id))).rows.forEach(
      (r) => {
        if (r.customerId)
          dues.set(r.customerId, (dues.get(r.customerId) ?? 0) + r.due);
      },
    );

    return {
      items: items.map((c) => ({
        ...c,
        lastActivity: latest.get(c.id) ?? null,
        liveDues: money(dues.get(c.id)),
      })),
      total,
      page,
      pageSize,
    };
  }

  async getCustomerById(id: string) {
    const customer = await this.customerRepository.findCustomerById(id);

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    return customer;
  }

  async searchCustomers(search: string) {
    return this.customerRepository.searchCustomers(search);
  }

  async updateCustomer(id: string, dto: UpdateCustomerDto, userId?: string) {
    const customer = await this.customerRepository.findCustomerById(id);

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const data: Parameters<CustomerRepository['updateCustomer']>[1] = {
      customerName: dto.customerName,
      email: dto.email,
      address: dto.address,
      notes: dto.notes,
      isActive: dto.isActive,
      paysAfterDelivery: dto.paysAfterDelivery,
      updatedById: userId ?? null,
    };

    if (dto.phone !== undefined) {
      const phoneNormalized = normalizePhone(dto.phone);
      data.phone = displayPhone(dto.phone);
      data.phoneNormalized = phoneNormalized;

      if (phoneNormalized && phoneNormalized !== customer.phoneNormalized) {
        const existing =
          await this.customerRepository.findActiveByPhoneNormalized(
            phoneNormalized,
            id,
          );
        if (existing.length) {
          if (!dto.confirmDifferentPerson) {
            throw this.phoneConflict(existing);
          }
          data.notes = appendNote(
            dto.notes ?? customer.notes,
            sharesPhoneNote(existing[0].id),
          );
        }
      }
    }

    return this.customerRepository.updateCustomer(id, data);
  }

  async getPossibleDuplicates(id: string) {
    const customer = await this.getCustomerById(id);
    const others = await this.customerRepository.findOtherUnmergedCustomers(id);
    const key = nameKey(customer.customerName);

    const result: {
      id: string;
      customerName: string;
      phone: string | null;
      reason: 'SAME_NAME' | 'SHARED_PHONE';
    }[] = [];

    for (const other of others) {
      if (
        customer.phoneNormalized &&
        other.phoneNormalized === customer.phoneNormalized &&
        !namesMatch(other.customerName, customer.customerName)
      ) {
        result.push({
          id: other.id,
          customerName: other.customerName,
          phone: other.phone,
          reason: 'SHARED_PHONE',
        });
      } else if (
        key &&
        nameKey(other.customerName) === key &&
        (!customer.phoneNormalized || !other.phoneNormalized)
      ) {
        result.push({
          id: other.id,
          customerName: other.customerName,
          phone: other.phone,
          reason: 'SAME_NAME',
        });
      }
    }

    return result;
  }

  async mergeCustomer(targetId: string, sourceId: string, actorId?: string) {
    if (targetId === sourceId) {
      throw new BadRequestException('A customer cannot be merged into itself');
    }

    const [target, source] = await Promise.all([
      this.customerRepository.findCustomerById(targetId),
      this.customerRepository.findCustomerById(sourceId),
    ]);

    if (!target) throw new NotFoundException('Target customer not found');
    if (!source) throw new NotFoundException('Source customer not found');

    if (source.mergedIntoId) {
      throw new ConflictException(
        `Customer ${sourceId} is already merged into ${source.mergedIntoId}`,
      );
    }
    if (target.mergedIntoId) {
      throw new ConflictException(
        `Customer ${targetId} is already merged into ${target.mergedIntoId}`,
      );
    }

    return this.customerRepository.mergeCustomers(targetId, sourceId, actorId);
  }

  async getProfile(id: string) {
    const customer = await this.getCustomerById(id);
    const data = await this.customerRepository.findProfileData(id);

    const liveOrderValue = data.liveOrders
      .filter((o) => o.status !== 'CANCELLED')
      .reduce((sum, o) => sum + orderTotal(o), 0);

    // TASK-08 P1: one dues rule — order dues (total − collected) + market sale dues.
    const liveDues = (await this.customerRepository.dues([id])).totalDue;

    const ordersAwaitingPayment = data.liveOrders.filter(
      (o) => o.payment?.mode === 'PENDING',
    ).length;

    // Historical money is never "dues": it is reported separately and never added to live figures.
    const historicalSum = (status: 'PAID' | 'PENDING' | 'UNKNOWN') =>
      money(
        data.historicalOrders
          .filter((h) => h.paymentStatus === status)
          .reduce((s, h) => s + Number(h.totalAmount), 0),
      );

    return {
      customer,
      ...data,
      summary: {
        liveOrderValue: money(liveOrderValue),
        liveDues: money(liveDues),
        ordersAwaitingPayment,
        historicalPaidValue: historicalSum('PAID'),
        historicalMarkedPending: historicalSum('PENDING'),
        historicalPaymentNotRecorded: historicalSum('UNKNOWN'),
      },
    };
  }

  async getCustomerHistory(id: string) {
    const customer = await this.customerRepository.findCustomerHistory(id);

    if (!customer) {
      throw new NotFoundException(`Customer with ID ${id} not found`);
    }

    return customer;
  }
}
