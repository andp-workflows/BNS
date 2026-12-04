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

    const existingMarketDay =
      await this.farmerMarketRepository.findMarketDayByDateAndVenue(
        marketDate,
        dto.venue,
      );

    if (existingMarketDay) {
      throw new ConflictException(
        `A market day already exists for this date at ${dto.venue}`,
      );
    }

    return this.farmerMarketRepository.createMarketDay(marketDate, dto.venue);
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
            `Cannot close: stock is unaccounted (${list}). Ask the Owner to close with a note.`,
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

  async getMarketDayLines(id: string) {
    await this.getMarketDayById(id);
    return this.farmerMarketRepository.getMarketDayLines(id);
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
        'Pre-orders can only be entered while the market day is in DRAFT status',
      );
    }
    if (orderType === 'WALK_IN' && status === 'CLOSED') {
      throw new ConflictException(
        'Walk-in sales cannot be entered for a CLOSED market day',
      );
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
  ) {
    const marketDay =
      await this.farmerMarketRepository.findMarketDayById(marketDayId);

    if (!marketDay) {
      throw new NotFoundException('Market day not found');
    }

    // F3: preparation (extra stock carried) can happen after the lock.
    if (marketDay.status !== 'DRAFT' && marketDay.status !== 'LOCKED') {
      throw new ConflictException(
        'Market stock can only be added while the market day is in DRAFT or LOCKED status',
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
        'Market stock quantity cannot exceed available batch stock',
      );
    }

    return this.farmerMarketRepository.createMarketStock({
      marketDayId,
      productId,
      batchId,
      quantitySent,
      userId,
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
        'Market movements can only be recorded for a LOCKED market day',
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
    });
  }

  /** F6: fast walk-in entry during the market (day must be LOCKED). */
  async createWalkIn(marketDayId: string, dto: WalkInDto, userId: string) {
    const marketDay = await this.getMarketDayById(marketDayId);

    if (marketDay.status !== 'LOCKED') {
      throw new ConflictException(
        'Walk-in sales are entered while the market day is LOCKED (at the market)',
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
      lines: dto.lines,
      payment: dto.payment,
    });
  }
}
