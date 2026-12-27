import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateMarketDayDto } from '../dto/create-market-day.dto';
import { FarmerMarketRepository } from '../repositories/farmer-market.repository';
import { CreateFarmerMarketOrderDto } from '../dto/create-farmer-market-order.dto';
import { CreateFarmerMarketOrderItemDto } from '../dto/create-farmer-market-order-item.dto';
import { CreateFarmerMarketMovementDto } from '../dto/create-farmer-market-movement.dto';
import { WalkInDto } from '../dto/walk-in.dto';
import { ProductsService } from '../../products/services/products.service';

type DayStatus = 'DRAFT' | 'LOCKED' | 'CLOSED';
type Actor = { id: string; role?: string };

/** F2: the only allowed status moves. */
const ALLOWED_MOVES: Record<DayStatus, DayStatus[]> = {
  DRAFT: ['LOCKED'],
  LOCKED: ['CLOSED', 'DRAFT'],
  CLOSED: [],
};

@Injectable()
export class FarmerMarketService {
  constructor(
    private readonly farmerMarketRepository: FarmerMarketRepository,
    private readonly productsService: ProductsService,
  ) {}

  async createMarketDay(dto: CreateMarketDayDto) {
    const marketDate = new Date(dto.marketDate);
    const names = (dto.pickupPoints ?? []).map((p) => p.name.toLowerCase());
    if (new Set(names).size !== names.length)
      throw new BadRequestException(
        'Two pickup points have the same name. Give each its own name.',
      );
    const venue =
      dto.venue?.trim() ||
      (dto.pickupPoints ?? [])
        .map((p) => p.name)
        .join(' / ')
        .slice(0, 120);
    if (!venue) throw new BadRequestException('Add at least one pickup point.');

    const existingMarketDay =
      await this.farmerMarketRepository.findMarketDayByDateAndVenue(
        marketDate,
        venue,
      );

    if (existingMarketDay) {
      throw new ConflictException(
        `A market day already exists for this date at ${venue}. Open it from the list, or choose other pickup points.`,
      );
    }

    return this.farmerMarketRepository.createMarketDay(
      marketDate,
      venue,
      dto.pickupPoints,
    );
  }

  async getAllMarketDays() {
    return this.farmerMarketRepository.findAllMarketDays();
  }

  async getMarketDayById(id: string) {
    const marketDay = await this.farmerMarketRepository.findMarketDayById(id);

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    return marketDay;
  }

  /** Owner only (route guard); DRAFT or LOCKED; unique per date + venue; audited. */
  async updateMarketDayVenue(id: string, venue: string, actorId: string) {
    const day = await this.getMarketDayById(id);
    if (day.status === 'CLOSED') {
      throw new ConflictException(
        'The venue cannot be changed on a CLOSED market day',
      );
    }
    if (day.venue === venue) return day;
    const clash = await this.farmerMarketRepository.findMarketDayByDateAndVenue(
      day.marketDate,
      venue,
    );
    if (clash) {
      throw new ConflictException(
        `A market day already exists for this date at ${venue}`,
      );
    }
    try {
      return await this.farmerMarketRepository.updateMarketDayVenue(id, venue, {
        actorId,
        from: day.venue,
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') {
        throw new ConflictException(
          `A market day already exists for this date at ${venue}`,
        );
      }
      throw e;
    }
  }

  /**
   * F2 + F7. DRAFT→LOCKED (Staff/Owner); LOCKED→DRAFT (Owner only);
   * LOCKED→CLOSED when every line is accounted for, otherwise Owner only with a
   * note (kept in the audit entry); CLOSED is final. Every change is audited.
   */
  async updateMarketDayStatus(
    id: string,
    status: DayStatus,
    actor?: Actor,
    note?: string,
  ) {
    const day = await this.getMarketDayById(id);
    const from = day.status;
    const allowed = ALLOWED_MOVES[from];

    if (!allowed.includes(status)) {
      throw new ConflictException(
        allowed.length
          ? `A ${from} market day can only move to ${allowed.join(' or ')}`
          : `A ${from} market day is final and cannot change`,
      );
    }

    const isOwner = actor?.role === 'ADMIN';
    const extra: Record<string, unknown> = {};

    if (from === 'LOCKED' && status === 'DRAFT' && !isOwner) {
      throw new ForbiddenException('Only the Owner can unlock a market day');
    }

    if (from === 'LOCKED' && status === 'CLOSED') {
      const unaccounted = (
        await this.farmerMarketRepository.getMarketDayLines(id)
      ).filter((l) => l.unaccounted);

      if (unaccounted.length) {
        const list = unaccounted
          .map(
            (l) =>
              `${l.productName} ${l.variantOrSize} batch ${l.batchNumber}: ${l.remaining} unaccounted`,
          )
          .join('; ');
        if (!isOwner) {
          throw new ConflictException(
            `Some stock is not accounted for (${list}). Count what came back on the Close day step, or ask the Owner to close with a note.`,
          );
        }
        if (!note?.trim()) {
          throw new BadRequestException(
            `A note is required to close with unaccounted stock (${list})`,
          );
        }
        extra.note = note.trim();
        extra.unaccounted = unaccounted.map((l) => ({
          productId: l.productId,
          batchNumber: l.batchNumber,
          remaining: l.remaining,
        }));
      } else if (note?.trim()) {
        extra.note = note.trim();
      }
    }

    return this.farmerMarketRepository.updateMarketDayStatus(
      id,
      status,
      actor?.id ? { actorId: actor.id, from, extra } : undefined,
    );
  }

  /** With a car: that car's lines, and how much of each may be sold to walk-ins. */
  async getMarketDayLines(id: string, routeId?: string) {
    await this.getMarketDayById(id);
    return routeId
      ? this.farmerMarketRepository.getCarLines(id, routeId)
      : this.farmerMarketRepository.getMarketDayLines(id);
  }

  /** TASK-13 WP-B: pre-ordered / sent / extra / short per product. */
  async getProductTotals(id: string) {
    await this.getMarketDayById(id);
    return this.farmerMarketRepository.getProductTotals(id);
  }

  /** F3: PRE_ORDER only while DRAFT; WALK_IN while DRAFT or LOCKED; nothing in CLOSED. */
  private assertOrderStage(status: string, orderType: 'PRE_ORDER' | 'WALK_IN') {
    if (orderType === 'PRE_ORDER' && status !== 'DRAFT') {
      throw new ConflictException(
        status === 'CLOSED'
          ? 'This market day is closed.'
          : 'This market has started, so no new pre-orders. Sell it as a walk-in instead.',
      );
    }
    if (orderType === 'WALK_IN' && status === 'CLOSED') {
      throw new ConflictException('This market day is closed.');
    }
  }

  async createOrder(dto: CreateFarmerMarketOrderDto, userId: string) {
    const marketDay = await this.farmerMarketRepository.findMarketDayById(
      dto.marketDayId,
    );

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    this.assertOrderStage(marketDay.status, dto.orderType);

    return this.farmerMarketRepository.createOrder({
      marketDayId: dto.marketDayId,
      userId,
      orderType: dto.orderType,
      customerName: dto.customerName,
      customerPhone: dto.customerPhone,
      pickupPointId: dto.pickupPointId,
    });
  }

  async createOrderItem(dto: CreateFarmerMarketOrderItemDto) {
    const order = await this.farmerMarketRepository.findOrderById(dto.orderId);

    if (!order) {
      throw new NotFoundException('Farmer market order not found');
    }

    const product = await this.farmerMarketRepository.findProductById(
      dto.productId,
    );

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    await this.productsService.assertActiveProduct(dto.productId);

    const marketDay = await this.farmerMarketRepository.findMarketDayById(
      order.marketDayId,
    );

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    this.assertOrderStage(marketDay.status, order.orderType);

    return this.farmerMarketRepository.createOrderItem({
      orderId: dto.orderId,
      productId: dto.productId,
      quantity: dto.quantity,
    });
  }

  async getOrderById(id: string) {
    const order = await this.farmerMarketRepository.findOrderById(id);

    if (!order) {
      throw new NotFoundException('Farmer market order not found');
    }

    return order;
  }

  async getOrdersByMarketDay(marketDayId: string) {
    const marketDay =
      await this.farmerMarketRepository.findMarketDayById(marketDayId);

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    return this.farmerMarketRepository.findOrdersByMarketDay(marketDayId);
  }

  async createMarketStock(
    marketDayId: string,
    productId: string,
    batchId: string,
    quantitySent: number,
    userId: string,
    routeId?: string,
    crate?: 'ORDER' | 'EXTRA',
  ) {
    const marketDay =
      await this.farmerMarketRepository.findMarketDayById(marketDayId);

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    // F3: preparation (extra stock carried) can happen after the lock.
    if (marketDay.status !== 'DRAFT' && marketDay.status !== 'LOCKED') {
      throw new ConflictException(
        'This market day is closed, so no more stock can be loaded.',
      );
    }

    const product =
      await this.farmerMarketRepository.findProductById(productId);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    await this.productsService.assertActiveProduct(productId);

    const batch = await this.farmerMarketRepository.findBatchById(batchId);

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    if (batch.productId !== productId) {
      throw new ConflictException(
        'Batch does not belong to the selected product',
      );
    }

    if (Number(batch.currentQuantity) < quantitySent) {
      throw new ConflictException(
        `Only ${Number(batch.currentQuantity)} left in batch ${batch.batchNumber}. Choose a smaller quantity or another batch.`,
      );
    }

    return this.farmerMarketRepository.createMarketStock({
      marketDayId,
      productId,
      batchId,
      quantitySent,
      userId,
      routeId,
      crate,
    });
  }

  async getMarketStocksByMarketDay(marketDayId: string) {
    const marketDay =
      await this.farmerMarketRepository.findMarketDayById(marketDayId);

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    return this.farmerMarketRepository.findMarketStocksByMarketDay(marketDayId);
  }

  async createFarmerMarketMovement(
    dto: CreateFarmerMarketMovementDto,
    userId: string,
  ) {
    const marketDay = await this.farmerMarketRepository.findMarketDayById(
      dto.marketDayId,
    );

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    if (marketDay.status !== 'LOCKED') {
      throw new ConflictException(
        marketDay.status === 'CLOSED'
          ? 'This market day is closed.'
          : 'Gifts, samples and damage are recorded after you tap Start market.',
      );
    }

    const product = await this.farmerMarketRepository.findProductById(
      dto.productId,
    );

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const batch = await this.farmerMarketRepository.findBatchById(dto.batchId);

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    if (batch.productId !== dto.productId) {
      throw new ConflictException(
        'Batch does not belong to the selected product',
      );
    }

    return this.farmerMarketRepository.createFarmerMarketMovement({
      marketDayId: dto.marketDayId,
      productId: dto.productId,
      batchId: dto.batchId,
      movementType: dto.movementType,
      quantity: dto.quantity,
      userId,
      note: dto.note,
      routeId: dto.routeId,
    });
  }

  /** F6: fast walk-in entry during the market (day must be LOCKED). */
  async createWalkIn(marketDayId: string, dto: WalkInDto, userId: string) {
    const marketDay = await this.getMarketDayById(marketDayId);

    if (marketDay.status !== 'LOCKED') {
      throw new ConflictException(
        marketDay.status === 'CLOSED'
          ? 'This market day is closed.'
          : 'Selling starts when you tap Start market.',
      );
    }

    if (dto.payment.status === 'PAID' && dto.payment.pendingAmount) {
      throw new BadRequestException('A paid walk-in has no pending amount');
    }
    if (dto.payment.status === 'PENDING' && dto.payment.mode) {
      throw new BadRequestException(
        'A pending walk-in has no payment mode yet',
      );
    }

    for (const line of dto.lines) {
      await this.productsService.assertActiveProduct(line.productId);
      const batch = await this.farmerMarketRepository.findBatchById(
        line.batchId,
      );
      if (!batch || batch.productId !== line.productId) {
        throw new BadRequestException(
          'Each line needs a batch of the selected product',
        );
      }
    }

    const phone = dto.customerPhone?.trim();
    return this.farmerMarketRepository.createWalkIn({
      marketDayId,
      userId,
      customerName:
        dto.customerName?.trim() ||
        (phone ? `Walk-in ${phone.replace(/\D/g, '').slice(-4)}` : 'Walk-in'),
      customerPhone: phone || undefined,
      routeId: dto.routeId,
      pickupPointId: dto.pickupPointId,
      lines: dto.lines,
      payment: dto.payment,
    });
  }
}
