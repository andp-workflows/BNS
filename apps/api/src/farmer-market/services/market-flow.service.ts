import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaymentMode, Prisma } from '@prisma/client';

import { AuditService } from '../../audit/audit.service';
import { dayDmy } from '../../common/ist';
import {
  inCars,
  openPreOrders,
  productLabel,
  sharedStock,
  withSharedStock,
} from '../../common/shared-stock';
import { findOrCreateCustomer } from '../../customers/match';
import { normalizePhone } from '../../customers/phone';
import { PrismaService } from '../../prisma/prisma.service';
import { marketDayReport, NOT_COLLECTED } from '../day-report';
import type {
  AddPickupPointDto,
  CloseCarDto,
  HandOverDto,
  LoadCarDto,
  MarketProductsDto,
  PaperDto,
  PreOrderDto,
  UpdatePickupPointDto,
} from '../dto/market-flow.dto';
import { marketDayLines } from '../market-stock';
import {
  createMarketOrderTx,
  keptForOthers,
  pricesOf,
  sendStockTx,
} from '../repositories/farmer-market.repository';

type Tx = Prisma.TransactionClient;
type Items = { productId: string; quantity: number }[];

/** At or below this many left after pre-orders, the day page says "Running low". */
export const RUNNING_LOW = 5;
const TX = { timeout: 30_000, maxWait: 30_000 };
const r2 = (n: number) => Math.round(n * 100) / 100;
const istDay = (d: Date) =>
  new Date(d.getTime() + 5.5 * 36e5).toISOString().slice(0, 10);

/** One line per product, however the caller split it. */
export const mergeItems = (items: Items): Items => {
  const m = new Map<string, number>();
  for (const i of items)
    m.set(i.productId, r2((m.get(i.productId) ?? 0) + i.quantity));
  return [...m].map(([productId, quantity]) => ({ productId, quantity }));
};

const PRE_ORDER_INCLUDE = {
  items: {
    include: {
      product: { select: { productName: true, variantOrSize: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
  pickupPoint: { select: { id: true, name: true, pickupTime: true } },
  route: { select: { id: true, name: true } },
  sales: { select: { pendingAmount: true, pendingMode: true } },
} satisfies Prisma.FarmerMarketOrderInclude;

/** TASK-27: the farmers market, from plan to close, as her staff do it. */
@Injectable()
export class MarketFlowService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- reading

  private async day(db: Tx | PrismaService, id: string) {
    const day = await db.marketDay.findUnique({
      where: { id },
      include: {
        routes: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
        pickupPoints: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
      },
    });
    if (!day) throw new NotFoundException('Market day not found');
    return day;
  }

  private notClosed(status: string) {
    if (status === 'CLOSED')
      throw new ConflictException('This market day is closed.');
  }

  private planning(status: string, what: string) {
    this.notClosed(status);
    if (status !== 'DRAFT')
      throw new ConflictException(`This market has started, so ${what}.`);
  }

  async pickupNames() {
    const rows = await this.prisma.marketPickupPoint.findMany({
      orderBy: { createdAt: 'desc' },
      select: { name: true, pickupTime: true },
      take: 500,
    });
    const seen = new Map<string, { name: string; pickupTime: string | null }>();
    for (const r of rows) {
      const k = r.name.toLowerCase();
      if (!seen.has(k)) seen.set(k, r);
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Everything the market day page needs, in one answer. */
  async board(id: string) {
    const day = await this.day(this.prisma, id);
    const [listed, orders] = await Promise.all([
      this.prisma.marketProduct.findMany({
        where: { marketDayId: id },
        include: { product: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.farmerMarketOrder.findMany({
        where: { marketDayId: id, orderType: 'PRE_ORDER' },
        include: PRE_ORDER_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const ordered = new Map<string, number>();
    for (const o of orders) {
      if (o.status === 'CANCELLED') continue;
      for (const i of o.items)
        ordered.set(
          i.productId,
          r2((ordered.get(i.productId) ?? 0) + Number(i.quantity)),
        );
    }
    const extraIds = [...ordered.keys()].filter(
      (p) => !listed.some((l) => l.productId === p),
    );
    const more = extraIds.length
      ? await this.prisma.product.findMany({ where: { id: { in: extraIds } } })
      : [];
    const all = [
      ...listed.map((l) => ({ p: l.product, cap: l.cap, listed: true })),
      ...more.map((p) => ({ p, cap: null, listed: false })),
    ];
    const shared = await sharedStock(
      this.prisma,
      all.map((a) => a.p.id),
    );
    const [cars, waiting] = await Promise.all([
      inCars(
        this.prisma,
        day.routes.map((r) => r.id),
      ),
      openPreOrders(this.prisma),
    ]);
    const spare = (productId: string) =>
      day.routes.reduce(
        (n, r) =>
          r.closedAt
            ? n
            : n +
              Math.max(
                0,
                (cars.get(`${r.id}|${productId}`) ?? 0) -
                  (waiting.get(`${r.id}|${productId}`) ?? 0),
              ),
        0,
      );
    const products = all.map(({ p, cap, listed: on }) => {
      const s = shared.get(p.id)!;
      const pre = ordered.get(p.id) ?? 0;
      const byStock = Math.max(0, r2(s.free + spare(p.id)));
      const left =
        cap === null
          ? byStock
          : Math.max(0, Math.min(byStock, Number(cap) - pre));
      return {
        productId: p.id,
        sku: p.sku,
        productName: p.productName,
        variantOrSize: p.variantOrSize,
        label: productLabel(p),
        category: p.category,
        price: Number(p.sellingPrice),
        cap: cap === null ? null : Number(cap),
        listed: on,
        inStock: s.inStock,
        preOrdered: pre,
        left: r2(left),
        soldOut: left <= 0,
        runningLow: left > 0 && left <= RUNNING_LOW,
      };
    });
    const preOrders = orders.map((o) => this.view(o));
    const open = preOrders.filter((o) => o.status === 'OPEN');
    return {
      day: {
        id: day.id,
        marketDate: day.marketDate,
        name: day.venue,
        status: day.status,
      },
      routes: day.routes.map((r) => {
        const mine = open.filter((o) => o.routeId === r.id);
        const toLoad = [...waiting]
          .filter(([k]) => k.startsWith(`${r.id}|`))
          .reduce(
            (n, [k, q]) => n + Math.max(0, q - Math.max(0, cars.get(k) ?? 0)),
            0,
          );
        return {
          id: r.id,
          name: r.name,
          closedAt: r.closedAt,
          closeNote: r.closeNote,
          openPreOrders: mine.length,
          toLoad: r2(toLoad),
          inCar: r2(
            [...cars]
              .filter(([k]) => k.startsWith(`${r.id}|`))
              .reduce((n, [, q]) => n + q, 0),
          ),
        };
      }),
      pickupPoints: day.pickupPoints.map((p) => ({
        id: p.id,
        name: p.name,
        pickupTime: p.pickupTime,
        routeId: p.routeId,
        openPreOrders: open.filter((o) => o.pickupPointId === p.id).length,
      })),
      products,
      preOrders,
      counts: {
        preOrders: preOrders.filter((o) => o.status !== 'CANCELLED').length,
        open: open.length,
        handedOver: preOrders.filter((o) => o.status === 'COMPLETED').length,
        noPickupPoint: open.filter((o) => !o.pickupPointId).length,
        noPhone: open.filter((o) => !o.customerPhone).length,
      },
    };
  }

  private view(
    o: Prisma.FarmerMarketOrderGetPayload<{
      include: typeof PRE_ORDER_INCLUDE;
    }>,
  ) {
    const items = o.items.map((i) => ({
      productId: i.productId,
      label: productLabel(i.product),
      quantity: Number(i.quantity),
      unitPrice: Number(i.unitPrice ?? 0),
      amount: r2(Number(i.quantity) * Number(i.unitPrice ?? 0)),
    }));
    const upiPending = r2(
      o.sales
        .filter((s) => s.pendingMode === 'UPI')
        .reduce((n, s) => n + Number(s.pendingAmount), 0),
    );
    return {
      id: o.id,
      customerName: o.customerName ?? '',
      customerPhone: o.customerPhone,
      pickupPointId: o.pickupPointId,
      pickupPoint: o.pickupPoint?.name ?? null,
      pickupTime: o.pickupPoint?.pickupTime ?? null,
      routeId: o.routeId,
      car: o.route?.name ?? null,
      status: o.status,
      cancelReason: o.cancelReason,
      note: o.note,
      handedOverAt: o.handedOverAt,
      createdAt: o.createdAt,
      items,
      amount: r2(items.reduce((n, i) => n + i.amount, 0)),
      due: r2(o.sales.reduce((n, s) => n + Number(s.pendingAmount), 0)),
      upiPending,
    };
  }

  // ---------------------------------------------------------------- 1 plan

  private async newRoute(tx: Tx, marketDayId: string, name?: string) {
    const count = await tx.marketRoute.count({ where: { marketDayId } });
    const label = name || `Car ${count + 1}`;
    const same = await tx.marketRoute.findFirst({
      where: { marketDayId, name: { equals: label, mode: 'insensitive' } },
    });
    return (
      same ??
      tx.marketRoute.create({
        data: { marketDayId, name: label, sortOrder: count },
      })
    );
  }

  async addPickupPoint(id: string, dto: AddPickupPointDto, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const day = await this.day(tx, id);
      this.notClosed(day.status);
      if (
        day.pickupPoints.some(
          (p) => p.name.toLowerCase() === dto.name.toLowerCase(),
        )
      )
        throw new ConflictException(
          `${dto.name} is already on this market day. Choose another name.`,
        );
      let route = dto.routeId
        ? day.routes.find((r) => r.id === dto.routeId)
        : dto.car
          ? await this.newRoute(tx, id, dto.car)
          : day.routes[0];
      route ??= await this.newRoute(tx, id);
      if (route.closedAt)
        throw new ConflictException(
          `${route.name} is closed. Choose another car.`,
        );
      const p = await tx.marketPickupPoint.create({
        data: {
          marketDayId: id,
          routeId: route.id,
          name: dto.name,
          pickupTime: dto.pickupTime || null,
          sortOrder: day.pickupPoints.length,
        },
      });
      await AuditService.record(
        tx,
        actorId,
        'market-day.pickup-add',
        'MarketDay',
        id,
        null,
        {
          pickupPoint: dto.name,
          car: route.name,
        },
      );
      return p;
    });
  }

  async updatePickupPoint(
    pointId: string,
    dto: UpdatePickupPointDto,
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.marketPickupPoint.findUnique({
        where: { id: pointId },
        include: { marketDay: true, route: true },
      });
      if (!p) throw new NotFoundException('Pickup point not found');
      this.notClosed(p.marketDay.status);
      const day = await this.day(tx, p.marketDayId);
      if (
        dto.name &&
        day.pickupPoints.some(
          (x) =>
            x.id !== pointId &&
            x.name.toLowerCase() === dto.name!.toLowerCase(),
        )
      )
        throw new ConflictException(
          `${dto.name} is already on this market day. Choose another name.`,
        );
      const move = dto.routeId && dto.routeId !== p.routeId;
      const to = move ? day.routes.find((r) => r.id === dto.routeId) : p.route;
      if (!to)
        throw new BadRequestException('Choose a car of this market day.');
      if (move)
        this.planning(
          p.marketDay.status,
          'a pickup point can’t change car any more',
        );
      const after = await tx.marketPickupPoint.update({
        where: { id: pointId },
        data: {
          name: dto.name,
          pickupTime:
            dto.pickupTime === undefined ? undefined : dto.pickupTime || null,
          routeId: to.id,
        },
      });
      if (move)
        await tx.farmerMarketOrder.updateMany({
          where: { pickupPointId: pointId, status: 'OPEN' },
          data: { routeId: to.id },
        });
      await AuditService.record(
        tx,
        actorId,
        'market-day.pickup-edit',
        'MarketDay',
        p.marketDayId,
        { pickupPoint: p.name, pickupTime: p.pickupTime, car: p.route.name },
        {
          pickupPoint: after.name,
          pickupTime: after.pickupTime,
          car: to.name,
        },
      );
      return after;
    });
  }

  async removePickupPoint(pointId: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.marketPickupPoint.findUnique({
        where: { id: pointId },
        include: {
          marketDay: true,
          _count: { select: { orders: true } },
        },
      });
      if (!p) throw new NotFoundException('Pickup point not found');
      this.planning(p.marketDay.status, 'pickup points stay as they are');
      if (p._count.orders)
        throw new ConflictException(
          `${p._count.orders} order${p._count.orders === 1 ? '' : 's'} belong${p._count.orders === 1 ? 's' : ''} to ${p.name}. Move them to another pickup point first.`,
        );
      const left = await tx.marketPickupPoint.count({
        where: { marketDayId: p.marketDayId },
      });
      if (left === 1)
        throw new ConflictException(
          'A market day needs one pickup point. Add another one first, or rename this one.',
        );
      await tx.marketPickupPoint.delete({ where: { id: pointId } });
      await AuditService.record(
        tx,
        actorId,
        'market-day.pickup-remove',
        'MarketDay',
        p.marketDayId,
        { pickupPoint: p.name },
        null,
      );
      return { removed: p.name };
    });
  }

  async addRoute(id: string, name: string | undefined, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const day = await this.day(tx, id);
      this.notClosed(day.status);
      const r = await this.newRoute(tx, id, name);
      await AuditService.record(
        tx,
        actorId,
        'market-day.car-add',
        'MarketDay',
        id,
        null,
        {
          car: r.name,
        },
      );
      return r;
    });
  }

  async setProducts(id: string, dto: MarketProductsDto, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const day = await this.day(tx, id);
      this.notClosed(day.status);
      const ids = dto.items.map((i) => i.productId);
      if (new Set(ids).size !== ids.length)
        throw new BadRequestException('A product is on the list twice.');
      const active = await tx.product.count({
        where: { id: { in: ids }, isActive: true },
      });
      if (active !== ids.length)
        throw new BadRequestException(
          'One of these products is no longer active. Remove it from the list.',
        );
      const before = await tx.marketProduct.findMany({
        where: { marketDayId: id },
      });
      const gone = before.filter((b) => !ids.includes(b.productId));
      if (gone.length) {
        const used = await tx.farmerMarketOrderItem.findFirst({
          where: {
            productId: { in: gone.map((g) => g.productId) },
            order: { marketDayId: id, orderType: 'PRE_ORDER', status: 'OPEN' },
          },
          include: { product: true },
        });
        if (used)
          throw new ConflictException(
            `${productLabel(used.product)} already has pre-orders on this day. Set its limit to 0 to stop new ones.`,
          );
      }
      await tx.marketProduct.deleteMany({ where: { marketDayId: id } });
      await tx.marketProduct.createMany({
        data: dto.items.map((i, n) => ({
          marketDayId: id,
          productId: i.productId,
          cap: i.cap ?? null,
          sortOrder: n,
        })),
      });
      await AuditService.record(
        tx,
        actorId,
        'market-day.products',
        'MarketDay',
        id,
        { products: before.length },
        { products: ids.length },
      );
      return { products: ids.length };
    }, TX);
  }

  async copyProducts(id: string, actorId: string) {
    const day = await this.day(this.prisma, id);
    this.notClosed(day.status);
    const last = await this.prisma.marketDay.findFirst({
      where: {
        id: { not: id },
        marketDate: { lte: day.marketDate },
        products: { some: {} },
      },
      orderBy: [{ marketDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        products: {
          include: { product: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!last)
      throw new ConflictException(
        'No earlier market day has a product list. Add products with the search.',
      );
    const now = await this.prisma.marketProduct.findMany({
      where: { marketDayId: id },
      orderBy: { sortOrder: 'asc' },
    });
    const items = [
      ...now.map((n) => ({
        productId: n.productId,
        cap: n.cap === null ? null : Number(n.cap),
      })),
      ...last.products
        .filter(
          (p) =>
            p.product.isActive && !now.some((n) => n.productId === p.productId),
        )
        .map((p) => ({ productId: p.productId, cap: null })),
    ];
    await this.setProducts(id, { items }, actorId);
    return {
      products: items.length,
      added: items.length - now.length,
      from: `${dayDmy(last.marketDate)}, ${last.venue}`,
    };
  }

  // ---------------------------------------------------------------- 2–3 pre-orders

  /** The rules every pre-order goes through, by hand or from the Google Form. */
  async createPreOrderTx(
    tx: Tx,
    marketDayId: string,
    dto: Omit<PreOrderDto, 'items'> & {
      items: Items;
      importKey?: string;
      createdAt?: Date;
    },
    actorId: string,
  ) {
    const items = mergeItems(dto.items);
    await this.checkOffered(tx, marketDayId, items);
    return withSharedStock(
      tx,
      new Map(items.map((i) => [i.productId, i.quantity])),
      async () => {
        const order = await createMarketOrderTx(tx, {
          marketDayId,
          userId: actorId,
          orderType: 'PRE_ORDER',
          customerName: dto.customerName,
          customerPhone: dto.customerPhone || undefined,
          pickupPointId: dto.pickupPointId,
          importKey: dto.importKey,
          note: dto.note || undefined,
          createdAt: dto.createdAt,
        });
        await this.writeItems(tx, order.id, items);
        await AuditService.record(
          tx,
          actorId,
          'pre-order.create',
          'FarmerMarketOrder',
          order.id,
          null,
          await this.snapshot(tx, order.id),
        );
        return order;
      },
    );
  }

  private async writeItems(tx: Tx, orderId: string, items: Items) {
    const price = await pricesOf(
      tx,
      items.map((i) => i.productId),
    );
    await tx.farmerMarketOrderItem.createMany({
      data: items.map((i) => ({
        orderId,
        ...i,
        unitPrice: price.get(i.productId) ?? null,
      })),
    });
  }

  /** On this day's list, active, and within the limit set for the day. */
  private async checkOffered(
    tx: Tx,
    marketDayId: string,
    items: Items,
    exceptOrderId?: string,
  ) {
    const ids = items.map((i) => i.productId);
    const [products, list] = await Promise.all([
      tx.product.findMany({ where: { id: { in: ids } } }),
      tx.marketProduct.findMany({ where: { marketDayId } }),
    ]);
    for (const i of items) {
      const p = products.find((x) => x.id === i.productId);
      if (!p?.isActive)
        throw new BadRequestException(
          `${p ? productLabel(p) : 'A product'} is no longer sold. Remove it from the pre-order.`,
        );
      const on = list.find((l) => l.productId === i.productId);
      if (list.length && !on)
        throw new ConflictException(
          `${productLabel(p)} is not on this market’s product list. Add it in the Plan step first.`,
        );
      if (on?.cap != null) {
        const taken = Number(
          (
            await tx.farmerMarketOrderItem.aggregate({
              where: {
                productId: i.productId,
                order: {
                  marketDayId,
                  orderType: 'PRE_ORDER',
                  status: { not: 'CANCELLED' },
                  ...(exceptOrderId ? { id: { not: exceptOrderId } } : {}),
                },
              },
              _sum: { quantity: true },
            })
          )._sum.quantity ?? 0,
        );
        const left = Math.max(0, r2(Number(on.cap) - taken));
        if (i.quantity > left)
          throw new ConflictException(
            left > 0
              ? `Only ${left} ${productLabel(p)} left for this market (limit ${Number(on.cap)}).`
              : `${productLabel(p)} is sold out for this market (limit ${Number(on.cap)}).`,
          );
      }
    }
  }

  private async snapshot(tx: Tx, id: string) {
    const o = await tx.farmerMarketOrder.findUniqueOrThrow({
      where: { id },
      include: PRE_ORDER_INCLUDE,
    });
    return {
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      pickupPoint: o.pickupPoint?.name ?? null,
      items: o.items
        .map((i) => `${Number(i.quantity)} × ${productLabel(i.product)}`)
        .join(', '),
      note: o.note,
      status: o.status,
    };
  }

  async createPreOrder(id: string, dto: PreOrderDto, actorId: string) {
    const day = await this.day(this.prisma, id);
    this.planning(
      day.status,
      'no new pre-orders. Sell it as a walk-in instead',
    );
    const order = await this.prisma.$transaction(
      (tx) => this.createPreOrderTx(tx, id, dto, actorId),
      TX,
    );
    return this.preOrder(order.id);
  }

  async preOrder(id: string) {
    const o = await this.prisma.farmerMarketOrder.findUnique({
      where: { id },
      include: PRE_ORDER_INCLUDE,
    });
    if (!o || o.orderType !== 'PRE_ORDER')
      throw new NotFoundException('Pre-order not found');
    return this.view(o);
  }

  private async openOrder(tx: Tx, id: string) {
    // One change at a time per pre-order (edit, cancel, handover, close).
    await tx.$queryRaw`SELECT id FROM "public"."farmer_market_orders" WHERE id = ${id} FOR UPDATE`;
    const o = await tx.farmerMarketOrder.findUnique({
      where: { id },
      include: { marketDay: true, items: true, route: true },
    });
    if (!o || o.orderType !== 'PRE_ORDER')
      throw new NotFoundException('Pre-order not found');
    this.notClosed(o.marketDay.status);
    if (o.status === 'COMPLETED')
      throw new ConflictException('This pre-order was already handed over.');
    if (o.status === 'CANCELLED')
      throw new ConflictException(
        'This pre-order was cancelled. Add a new one instead.',
      );
    return o;
  }

  async updatePreOrder(id: string, dto: PreOrderDto, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      const o = await this.openOrder(tx, id);
      const items = mergeItems(dto.items);
      const before = await this.snapshot(tx, id);
      const point = dto.pickupPointId
        ? await tx.marketPickupPoint.findFirst({
            where: { id: dto.pickupPointId, marketDayId: o.marketDayId },
          })
        : null;
      if (dto.pickupPointId && !point)
        throw new BadRequestException(
          'Choose a pickup point of this market day.',
        );
      const started = o.marketDay.status !== 'DRAFT';
      const routeId = point?.routeId ?? o.routeId;
      if (started && routeId !== o.routeId)
        throw new ConflictException(
          `The market has started and this order is in ${o.route?.name ?? 'its car'}. Choose a pickup point of the same car.`,
        );
      await this.checkOffered(tx, o.marketDayId, items, id);
      // Lines that stay keep the price they were taken at.
      const old = new Map(o.items.map((i) => [i.productId, i]));
      const wanted = new Map(items.map((i) => [i.productId, i.quantity]));
      const change = async () => {
        const phone = dto.customerPhone || null;
        const customerId = normalizePhone(phone)
          ? (
              await findOrCreateCustomer(tx, {
                name: dto.customerName,
                phoneRaw: phone!,
                createdById: actorId,
              })
            ).customerId
          : null;
        await tx.farmerMarketOrder.update({
          where: { id },
          data: {
            customerName: dto.customerName,
            customerPhone: phone,
            customerId,
            pickupPointId: point?.id ?? o.pickupPointId,
            routeId,
            note: dto.note === undefined ? undefined : dto.note || null,
          },
        });
        const price = await pricesOf(tx, [...wanted.keys()]);
        await tx.farmerMarketOrderItem.deleteMany({ where: { orderId: id } });
        await tx.farmerMarketOrderItem.createMany({
          data: items.map((i) => ({
            orderId: id,
            ...i,
            unitPrice:
              old.get(i.productId)?.unitPrice ?? price.get(i.productId) ?? null,
          })),
        });
      };
      await withSharedStock(tx, wanted, change);
      if (started && routeId) {
        // At the market only what is in the car can be promised.
        const [cars, pre] = [
          await inCars(tx, [routeId], [...wanted.keys()]),
          await openPreOrders(tx, { routeId, productIds: [...wanted.keys()] }),
        ];
        for (const i of items) {
          const k = `${routeId}|${i.productId}`;
          const over = r2((pre.get(k) ?? 0) - (cars.get(k) ?? 0));
          if (
            over > 0 &&
            i.quantity > Number(old.get(i.productId)?.quantity ?? 0)
          ) {
            const p = await tx.product.findUniqueOrThrow({
              where: { id: i.productId },
            });
            throw new ConflictException(
              `Only ${Math.max(0, r2(i.quantity - over))} ${productLabel(p)} left in ${o.route?.name ?? 'the car'} for this order.`,
            );
          }
        }
      }
      await AuditService.record(
        tx,
        actorId,
        'pre-order.edit',
        'FarmerMarketOrder',
        id,
        before,
        await this.snapshot(tx, id),
      );
    }, TX);
    return this.preOrder(id);
  }

  async cancelPreOrder(
    id: string,
    reason: string | undefined,
    actorId: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await this.openOrder(tx, id);
      const before = await this.snapshot(tx, id);
      await tx.farmerMarketOrder.update({
        where: { id },
        data: { status: 'CANCELLED', cancelReason: reason || null },
      });
      await AuditService.record(
        tx,
        actorId,
        'pre-order.cancel',
        'FarmerMarketOrder',
        id,
        before,
        { ...before, status: 'CANCELLED', reason: reason || null },
      );
    }, TX);
    return this.preOrder(id);
  }

  // ---------------------------------------------------------------- 4 load the cars

  /** What each car needs for its pre-orders, and what to take along to sell. */
  async loadPlan(id: string) {
    const day = await this.day(this.prisma, id);
    const routeIds = day.routes.map((r) => r.id);
    const [waiting, cars, stocks, last, list] = await Promise.all([
      openPreOrders(this.prisma),
      inCars(this.prisma, routeIds),
      this.prisma.marketStock.findMany({ where: { marketDayId: id } }),
      this.prisma.marketDay.findFirst({
        where: {
          id: { not: id },
          marketDate: { lte: day.marketDate },
          status: 'CLOSED',
          orders: { some: { orderType: 'WALK_IN', sales: { some: {} } } },
        },
        orderBy: [{ marketDate: 'desc' }, { createdAt: 'desc' }],
        include: { routes: true },
      }),
      this.prisma.marketProduct.findMany({
        where: { marketDayId: id },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);
    const sold = last
      ? await this.prisma.sale.findMany({
          where: {
            source: 'FARMER_MARKET',
            farmerMarketOrder: { marketDayId: last.id, orderType: 'WALK_IN' },
          },
          select: {
            productId: true,
            quantity: true,
            farmerMarketOrder: {
              select: { route: { select: { name: true } } },
            },
          },
        })
      : [];
    const ids = new Set<string>([
      ...list.map((l) => l.productId),
      ...stocks.map((s) => s.productId),
      ...sold.map((s) => s.productId),
      ...[...waiting.keys()]
        .filter((k) => routeIds.includes(k.split('|')[0]))
        .map((k) => k.split('|')[1]),
    ]);
    const products = await this.prisma.product.findMany({
      where: { id: { in: [...ids] } },
    });
    const shared = await sharedStock(this.prisma, [...ids]);
    const at = new Map(list.map((l, i) => [l.productId, i]));
    products.sort(
      (a, b) =>
        (at.get(a.id) ?? 999) - (at.get(b.id) ?? 999) ||
        productLabel(a).localeCompare(productLabel(b)),
    );
    const budget = new Map(
      products.map((p) => [p.id, Math.max(0, shared.get(p.id)!.free)]),
    );
    const sent = (route: string, product: string, crate: string) =>
      r2(
        stocks
          .filter(
            (s) =>
              s.routeId === route &&
              s.productId === product &&
              s.crate === crate,
          )
          .reduce((n, s) => n + Number(s.quantitySent), 0),
      );
    return {
      suggestionFrom: last
        ? { marketDate: last.marketDate, name: last.venue }
        : null,
      products: products.map((p) => ({
        productId: p.id,
        label: productLabel(p),
        price: Number(p.sellingPrice),
        free: Math.max(0, shared.get(p.id)!.free),
        inStock: shared.get(p.id)!.inStock,
      })),
      routes: day.routes.map((r) => {
        const sameCar = last?.routes.some((x) => x.name === r.name);
        return {
          id: r.id,
          name: r.name,
          closedAt: r.closedAt,
          pickupPoints: day.pickupPoints
            .filter((p) => p.routeId === r.id)
            .map((p) => p.name),
          orderCrate: products
            .map((p) => {
              const k = `${r.id}|${p.id}`;
              const needed = waiting.get(k) ?? 0;
              const toLoad = r2(
                Math.max(0, needed - Math.max(0, cars.get(k) ?? 0)),
              );
              return {
                productId: p.id,
                label: productLabel(p),
                needed,
                loaded: sent(r.id, p.id, 'ORDER'),
                toLoad,
                short: r2(Math.max(0, toLoad - shared.get(p.id)!.inStock)),
              };
            })
            .filter((x) => x.needed > 0 || x.loaded > 0),
          extraCrate: products
            .map((p) => {
              const lastSold = sold
                .filter(
                  (s) =>
                    s.productId === p.id &&
                    (!sameCar || s.farmerMarketOrder?.route?.name === r.name),
                )
                .reduce((n, s) => n + Number(s.quantity), 0);
              const loaded = sent(r.id, p.id, 'EXTRA');
              const share = sameCar
                ? lastSold
                : Math.ceil(lastSold / Math.max(1, day.routes.length));
              const suggest = loaded
                ? 0
                : Math.min(Math.ceil(share), Math.floor(budget.get(p.id)!));
              budget.set(p.id, budget.get(p.id)! - suggest);
              return {
                productId: p.id,
                label: productLabel(p),
                loaded,
                left: r2(
                  Math.max(
                    0,
                    (cars.get(`${r.id}|${p.id}`) ?? 0) -
                      (waiting.get(`${r.id}|${p.id}`) ?? 0),
                  ),
                ),
                lastSold: r2(lastSold),
                suggest,
              };
            })
            .filter((x) => x.loaded > 0 || x.suggest > 0),
        };
      }),
    };
  }

  /** Oldest expiry first, over as many batches as it takes. */
  private async pickBatches(tx: Tx, productId: string, quantity: number) {
    const batches = await tx.batch.findMany({
      where: {
        productId,
        currentQuantity: { gt: 0 },
        expiryDate: { gte: new Date() },
      },
      orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
    });
    const out: { batchId: string; quantity: number }[] = [];
    let need = quantity;
    for (const b of batches) {
      if (need <= 0) break;
      const q = Math.min(need, Number(b.currentQuantity));
      out.push({ batchId: b.id, quantity: q });
      need = r2(need - q);
    }
    if (need > 0) {
      const p = await tx.product.findUniqueOrThrow({
        where: { id: productId },
      });
      throw new ConflictException(
        `Only ${r2(quantity - need)} ${productLabel(p)} in stock, ${quantity} needed. Pack more, or change the pre-orders.`,
      );
    }
    return out;
  }

  private async openRoute(tx: Tx, marketDayId: string, routeId: string) {
    await tx.$queryRaw`SELECT id FROM "public"."market_routes" WHERE id = ${routeId} FOR UPDATE`;
    const route = await tx.marketRoute.findFirst({
      where: { id: routeId, marketDayId },
      include: { marketDay: true },
    });
    if (!route) throw new NotFoundException('Car not found on this market day');
    this.notClosed(route.marketDay.status);
    if (route.closedAt)
      throw new ConflictException(`${route.name} is already closed.`);
    return route;
  }

  async loadCar(
    marketDayId: string,
    routeId: string,
    dto: LoadCarDto,
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const route = await this.openRoute(tx, marketDayId, routeId);
      const extras = mergeItems(dto.extras ?? []);
      const need: Items = [];
      // Extra is always on top of the pre-orders, so those go in first either way.
      if (dto.orders || extras.length) {
        const [pre, cars] = [
          await openPreOrders(tx, { routeId }),
          await inCars(tx, [routeId]),
        ];
        for (const [k, wanted] of pre) {
          const q = r2(wanted - Math.max(0, cars.get(k) ?? 0));
          if (q > 0) need.push({ productId: k.split('|')[1], quantity: q });
        }
      }
      if (!need.length && !extras.length)
        return { car: route.name, orders: 0, extras: 0 };
      const wanted = new Map(
        [...need, ...extras].map((i) => [i.productId, i.quantity]),
      );
      await withSharedStock(
        tx,
        wanted,
        async () => {
          for (const [items, crate] of [
            [need, 'ORDER'],
            [extras, 'EXTRA'],
          ] as const)
            for (const i of items)
              for (const b of await this.pickBatches(
                tx,
                i.productId,
                i.quantity,
              ))
                await sendStockTx(tx, {
                  marketDayId,
                  productId: i.productId,
                  batchId: b.batchId,
                  quantitySent: b.quantity,
                  userId: actorId,
                  routeId,
                  crate,
                });
        },
        keptForOthers,
      );
      const sum = (x: Items) => r2(x.reduce((n, i) => n + i.quantity, 0));
      await AuditService.record(
        tx,
        actorId,
        'market-day.load',
        'MarketDay',
        marketDayId,
        null,
        {
          car: route.name,
          orderCrate: sum(need),
          extraCrate: sum(extras),
        },
      );
      return { car: route.name, orders: sum(need), extras: sum(extras) };
    }, TX);
  }

  // ---------------------------------------------------------------- 5 sell

  /** Handed over: the pre-order becomes sales from its car, soonest expiry first. */
  async handOver(id: string, dto: HandOverDto, actorId: string) {
    await this.prisma.$transaction(
      (tx) => this.handOverTx(tx, id, dto.payment, actorId),
      TX,
    );
    return this.preOrder(id);
  }

  private async handOverTx(
    tx: Tx,
    id: string,
    payment: HandOverDto['payment'],
    actorId: string,
    paper?: {
      upiReceived: boolean;
      at: Date;
      /** What was counted back per batch: hand over from the others first. */
      cameBack: Map<string, number>;
    },
  ) {
    const at = paper?.at ?? new Date();
    {
      const o = await this.openOrder(tx, id);
      if (o.marketDay.status === 'DRAFT')
        throw new ConflictException(
          'Handing over starts when you tap Start market.',
        );
      if (!o.routeId)
        throw new ConflictException(
          'This pre-order has no pickup point. Edit it and choose one.',
        );
      const route = await this.openRoute(tx, o.marketDayId, o.routeId);
      await tx.$queryRaw`SELECT id FROM "public"."market_stocks" WHERE "routeId" = ${o.routeId} FOR UPDATE`;
      const lines = await marketDayLines(tx, o.marketDayId, o.routeId);
      const expiry = new Map(
        (
          await tx.batch.findMany({
            where: { id: { in: lines.map((l) => l.batchId) } },
            select: { id: true, expiryDate: true },
          })
        ).map((b) => [b.id, b.expiryDate.getTime()]),
      );
      lines.sort((a, b) => expiry.get(a.batchId)! - expiry.get(b.batchId)!);
      const mode: PaymentMode | null =
        payment === 'CARD' ? 'HDFC' : payment === 'PAY_LATER' ? null : payment;
      const paidNow =
        payment === 'CASH' ||
        payment === 'CARD' ||
        (payment === 'UPI' && !!paper?.upiReceived);
      const price = await pricesOf(
        tx,
        o.items.map((i) => i.productId),
      );
      for (const i of o.items) {
        let need = Number(i.quantity);
        const have = r2(
          lines
            .filter((l) => l.productId === i.productId)
            .reduce((n, l) => n + Math.max(0, l.remaining), 0),
        );
        if (have < need) {
          const p = await tx.product.findUniqueOrThrow({
            where: { id: i.productId },
          });
          throw new ConflictException(
            paper
              ? `Only ${have} ${productLabel(p)} left in ${route.name} for ${o.customerName ?? 'this customer'}, who ordered ${need}. Check the sold numbers, or choose Not collected.`
              : `Only ${have} ${productLabel(p)} in ${route.name}, ${need} ordered. Edit the pre-order to what you can give, then hand it over.`,
          );
        }
        const unitPrice = Number(i.unitPrice ?? price.get(i.productId) ?? 0);
        const back = (l: (typeof lines)[number]) =>
          paper?.cameBack.get(`${l.productId}|${l.batchId}`) ?? 0;
        // On paper: first what did not come back, then (if the count says so) the rest.
        for (const [l, spare] of [
          ...(paper ? lines.map((l) => [l, true] as const) : []),
          ...lines.map((l) => [l, false] as const),
        ]) {
          if (need <= 0) break;
          const q = Math.min(need, r2(l.remaining - (spare ? back(l) : 0)));
          if (l.productId !== i.productId || q <= 0) continue;
          l.remaining = r2(l.remaining - q);
          need = r2(need - q);
          const value = r2(q * unitPrice);
          const sale = await tx.sale.create({
            data: {
              source: 'FARMER_MARKET',
              farmerMarketOrderId: id,
              productId: i.productId,
              batchId: l.batchId,
              quantity: q,
              unitPrice,
              paymentStatus: paidNow || value === 0 ? 'PAID' : 'PENDING',
              pendingAmount: paidNow ? 0 : value,
              pendingMode: paidNow ? null : mode,
              createdAt: at,
            },
          });
          if (paidNow && value > 0)
            await tx.salePaymentTransaction.create({
              data: {
                saleId: sale.id,
                amount: value,
                mode: mode!,
                paymentDate: at,
              },
            });
        }
      }
      await tx.farmerMarketOrder.update({
        where: { id },
        data: {
          status: 'COMPLETED',
          handedOverAt: at,
          handedOverById: actorId,
        },
      });
      await AuditService.record(
        tx,
        actorId,
        'pre-order.handover',
        'FarmerMarketOrder',
        id,
        { status: 'OPEN' },
        { status: 'COMPLETED', payment: payment, car: route.name },
      );
    }
  }

  /** "Payment received": the UPI (or pay-later) money of one market order arrived. */
  async paymentReceived(
    id: string,
    choice: 'CASH' | 'UPI' | 'CARD' | undefined,
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "public"."sales" WHERE "farmerMarketOrderId" = ${id} FOR UPDATE`;
      const sales = await tx.sale.findMany({
        where: {
          farmerMarketOrderId: id,
          paymentStatus: 'PENDING',
          pendingAmount: { gt: 0 },
        },
      });
      if (!sales.length)
        throw new ConflictException(
          'Nothing is waiting for payment on this order.',
        );
      const mode: PaymentMode = choice === 'CARD' ? 'HDFC' : (choice ?? 'UPI');
      let received = 0;
      for (const s of sales) {
        const amount = Number(s.pendingAmount);
        received = r2(received + amount);
        await tx.salePaymentTransaction.create({
          data: { saleId: s.id, amount, mode },
        });
        await tx.sale.update({
          where: { id: s.id },
          data: { pendingAmount: 0, paymentStatus: 'PAID' },
        });
        await AuditService.record(
          tx,
          actorId,
          'sale.payment',
          'Sale',
          s.id,
          { pendingAmount: amount },
          { pendingAmount: 0, received: amount, mode },
        );
      }
      return { received, mode };
    }, TX);
  }

  // ---------------------------------------------------------------- 6 close

  async closePreview(marketDayId: string, routeId: string) {
    const day = await this.day(this.prisma, marketDayId);
    const route = day.routes.find((r) => r.id === routeId);
    if (!route) throw new NotFoundException('Car not found on this market day');
    const [lines, orders, report, next] = await Promise.all([
      marketDayLines(this.prisma, marketDayId, routeId),
      this.prisma.farmerMarketOrder.findMany({
        where: { routeId, orderType: 'PRE_ORDER', status: 'OPEN' },
        include: PRE_ORDER_INCLUDE,
        orderBy: { customerName: 'asc' },
      }),
      marketDayReport(this.prisma, marketDayId),
      this.nextDay(this.prisma, day),
    ]);
    const price = await pricesOf(
      this.prisma,
      lines.map((l) => l.productId),
    );
    return {
      car: { id: route.id, name: route.name, closedAt: route.closedAt },
      lines: lines.map((l) => ({
        productId: l.productId,
        batchId: l.batchId,
        label: productLabel(l),
        batchNumber: l.batchNumber,
        sent: l.sent,
        sold: l.sold,
        gone: r2(l.gift + l.sample + l.damage),
        expected: Math.max(0, l.remaining),
        price: price.get(l.productId) ?? 0,
      })),
      uncollected: orders.map((o) => this.view(o)),
      money: report.cars.find((c) => c.id === routeId)!.money,
      nextDay: next
        ? { id: next.id, marketDate: next.marketDate, name: next.venue }
        : null,
      lastOpenCar: day.routes.every((r) => r.id === routeId || r.closedAt),
    };
  }

  private nextDay(
    db: Tx | PrismaService,
    day: { id: string; marketDate: Date },
  ) {
    return db.marketDay.findFirst({
      where: {
        id: { not: day.id },
        status: 'DRAFT',
        marketDate: { gte: day.marketDate },
      },
      orderBy: [{ marketDate: 'asc' }, { createdAt: 'asc' }],
      include: { pickupPoints: { orderBy: { sortOrder: 'asc' } } },
    });
  }

  /**
   * Close one car: count what came back (it goes back into stock), settle the pre-orders nobody
   * collected. A count that differs needs a note. When it is the day's only car, the day closes too.
   */
  async closeCar(
    marketDayId: string,
    routeId: string,
    dto: CloseCarDto,
    actorId: string,
  ) {
    return this.prisma.$transaction(
      (tx) => this.closeCarTx(tx, marketDayId, routeId, dto, actorId),
      TX,
    );
  }

  private async closeCarTx(
    tx: Tx,
    marketDayId: string,
    routeId: string,
    dto: CloseCarDto,
    actorId: string,
  ) {
    {
      const route = await this.openRoute(tx, marketDayId, routeId);
      if (route.marketDay.status === 'DRAFT')
        throw new ConflictException(
          'This market hasn’t started. Tap Start market first.',
        );
      await tx.$queryRaw`SELECT id FROM "public"."market_stocks" WHERE "routeId" = ${routeId} FOR UPDATE`;
      const lines = await marketDayLines(tx, marketDayId, routeId);
      const counts = new Map(
        dto.counts.map((c) => [`${c.productId}|${c.batchId}`, c.counted]),
      );
      const differences: string[] = [];
      const missing: string[] = [];
      for (const l of lines) {
        const counted = counts.get(`${l.productId}|${l.batchId}`);
        counts.delete(`${l.productId}|${l.batchId}`);
        if (counted === undefined) {
          if (l.remaining !== 0) missing.push(productLabel(l));
          continue;
        }
        const diff = r2(l.remaining - counted);
        if (diff)
          differences.push(
            `${productLabel(l)}: ${Math.abs(diff)} ${diff > 0 ? 'missing' : 'more than expected'}`,
          );
      }
      if (counts.size)
        throw new BadRequestException(
          'A counted product was not in this car. Refresh the page and count again.',
        );
      if (missing.length)
        throw new BadRequestException(
          `Count what came back for: ${missing.join(', ')}.`,
        );
      if (differences.length && !dto.note)
        throw new BadRequestException(
          `The count is different (${differences.join('; ')}). Write a short note, then close.`,
        );
      let returned = 0;
      for (const l of lines) {
        const q = dto.counts.find(
          (c) => c.productId === l.productId && c.batchId === l.batchId,
        )?.counted;
        if (!q) continue;
        returned = r2(returned + q);
        await tx.batch.update({
          where: { id: l.batchId },
          data: { currentQuantity: { increment: q } },
        });
        await tx.stockMovement.create({
          data: {
            marketDayId,
            marketRouteId: routeId,
            productId: l.productId,
            batchId: l.batchId,
            userId: actorId,
            movementType: 'RETURN',
            quantity: q,
            note: `Came back from the market in ${route.name}`,
          },
        });
      }
      const open = await tx.farmerMarketOrder.findMany({
        where: { routeId, orderType: 'PRE_ORDER', status: 'OPEN' },
        include: { items: true, pickupPoint: true },
      });
      const carry = dto.uncollected === 'CARRY' && open.length > 0;
      const next = carry ? await this.nextDay(tx, route.marketDay) : null;
      if (carry && !next)
        throw new ConflictException(
          'There is no next market day yet. Plan one first, or put these back in stock.',
        );
      for (const o of open)
        await tx.farmerMarketOrder.update({
          where: { id: o.id },
          data: {
            status: 'CANCELLED',
            cancelReason: next
              ? `${NOT_COLLECTED}, moved to ${dayDmy(next.marketDate)}`
              : `${NOT_COLLECTED}, back in stock`,
          },
        });
      const now = new Date();
      await tx.marketRoute.update({
        where: { id: routeId },
        data: {
          closedAt: now,
          closedById: actorId,
          closeNote: dto.note || null,
        },
      });
      if (next)
        for (const o of open)
          await this.createPreOrderTx(
            tx,
            next.id,
            {
              customerName: o.customerName ?? 'Customer',
              customerPhone: o.customerPhone ?? undefined,
              pickupPointId: next.pickupPoints.find(
                (p) =>
                  p.name.toLowerCase() === o.pickupPoint?.name.toLowerCase(),
              )?.id,
              items: o.items.map((i) => ({
                productId: i.productId,
                quantity: Number(i.quantity),
              })),
              note: `Moved from ${dayDmy(route.marketDay.marketDate)}`,
            },
            actorId,
          );
      await AuditService.record(
        tx,
        actorId,
        'market-day.car-close',
        'MarketDay',
        marketDayId,
        null,
        {
          car: route.name,
          returned,
          difference: differences.join('; ') || null,
          note: dto.note || null,
          uncollected: open.length,
          uncollectedTo: open.length ? (next ? 'next market' : 'stock') : null,
        },
      );
      const cars = await tx.marketRoute.count({ where: { marketDayId } });
      if (cars === 1) await this.finishDay(tx, marketDayId, actorId);
      return {
        car: route.name,
        returned,
        differences,
        uncollected: open.length,
        movedTo: next?.id ?? null,
        dayClosed: cars === 1,
      };
    }
  }

  /**
   * TASK-29: a market that ran on paper. One car's sheet becomes the same records a live day
   * makes (walk-in sale, gifts, hand-overs, close), all or nothing, dated on the market day.
   */
  async enterFromPaper(
    marketDayId: string,
    routeId: string,
    dto: PaperDto,
    actorId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const route = await this.openRoute(tx, marketDayId, routeId);
      if (route.marketDay.status === 'DRAFT')
        throw new ConflictException(
          'This market hasn’t started. Tap Start market first, then enter the sheet.',
        );
      await tx.$queryRaw`SELECT id FROM "public"."market_stocks" WHERE "routeId" = ${routeId} FOR UPDATE`;
      const open = await tx.farmerMarketOrder.findMany({
        where: { routeId, orderType: 'PRE_ORDER', status: 'OPEN' },
        orderBy: { createdAt: 'asc' },
      });
      const result = new Map(dto.orders.map((o) => [o.id, o.result]));
      const left = open.filter((o) => !result.has(o.id));
      if (left.length)
        throw new BadRequestException(
          `Choose what happened with: ${left.map((o) => o.customerName).join(', ')}.`,
        );
      if (result.size !== open.length)
        throw new ConflictException(
          'The pre-orders of this car have changed. Refresh the page and check the sheet again.',
        );
      const now = new Date();
      const evening = new Date(
        `${istDay(route.marketDay.marketDate)}T18:00:00+05:30`,
      );
      const at = evening < now ? evening : now;

      // Walk-ins and gifts name their batch, so they go before the hand-overs.
      const lines = await marketDayLines(tx, marketDayId, routeId);
      const byKey = new Map(
        lines.map((l) => [`${l.productId}|${l.batchId}`, l]),
      );
      for (const x of dto.lines) {
        const l = byKey.get(`${x.productId}|${x.batchId}`);
        if (!l)
          throw new BadRequestException(
            'A product on the sheet was not in this car. Refresh the page and check it again.',
          );
        const used = r2(x.sold + x.gift + x.sample + x.damage);
        if (used > l.remaining)
          throw new BadRequestException(
            `${productLabel(l)}, batch ${l.batchNumber}: ${used} sold or given away, but only ${l.remaining} in ${route.name}. Check the sheet.`,
          );
      }
      const sold = dto.lines.filter((x) => x.sold > 0);
      const price = await pricesOf(
        tx,
        sold.map((x) => x.productId),
      );
      const value = r2(
        sold.reduce(
          (n, x) => n + r2(x.sold * (price.get(x.productId) ?? 0)),
          0,
        ),
      );
      const received = r2(dto.money.cash + dto.money.upi + dto.money.card);
      if (received > value)
        throw new BadRequestException(
          `The walk-in money is ₹${r2(received - value)} more than what was sold (₹${value}). Check the sold numbers and the money.`,
        );
      if (sold.length) {
        const stops = await tx.marketPickupPoint.findMany({
          where: { routeId },
          select: { id: true },
        });
        const order = await createMarketOrderTx(tx, {
          marketDayId,
          userId: actorId,
          orderType: 'WALK_IN',
          customerName: 'Walk-ins from the sheet',
          routeId,
          // One stop: it was sold there. More stops: the sheet counts per car.
          pickupPointId: stops.length === 1 ? stops[0].id : null,
          createdAt: at,
        });
        const purse: [PaymentMode, number][] = [
          ['CASH', dto.money.cash],
          ['UPI', dto.money.upi],
          ['HDFC', dto.money.card],
        ];
        for (const x of sold) {
          const unitPrice = price.get(x.productId) ?? 0;
          await tx.farmerMarketOrderItem.create({
            data: {
              orderId: order.id,
              productId: x.productId,
              quantity: x.sold,
              unitPrice,
            },
          });
          let due = r2(x.sold * unitPrice);
          const paid: { mode: PaymentMode; amount: number }[] = [];
          for (const p of purse) {
            const amount = Math.min(due, p[1]);
            if (amount <= 0) continue;
            p[1] = r2(p[1] - amount);
            due = r2(due - amount);
            paid.push({ mode: p[0], amount });
          }
          await tx.sale.create({
            data: {
              source: 'FARMER_MARKET',
              farmerMarketOrderId: order.id,
              productId: x.productId,
              batchId: x.batchId,
              quantity: x.sold,
              unitPrice,
              paymentStatus: due > 0 ? 'PENDING' : 'PAID',
              pendingAmount: due,
              createdAt: at,
              paymentTransactions: {
                create: paid.map((p) => ({ ...p, paymentDate: at })),
              },
            },
          });
        }
      }
      for (const x of dto.lines)
        for (const [movementType, quantity] of [
          ['GIFT', x.gift],
          ['SAMPLE', x.sample],
          ['DAMAGE', x.damage],
        ] as const)
          if (quantity > 0)
            await tx.stockMovement.create({
              data: {
                marketDayId,
                marketRouteId: routeId,
                productId: x.productId,
                batchId: x.batchId,
                userId: actorId,
                movementType,
                quantity,
                note: 'From the market sheet',
                createdAt: at,
              },
            });
      const cameBack = new Map(
        dto.lines.map((x) => [`${x.productId}|${x.batchId}`, x.counted]),
      );
      for (const o of open) {
        const r = result.get(o.id)!;
        if (r === 'NOT_COLLECTED') continue;
        await this.handOverTx(
          tx,
          o.id,
          r === 'UPI_PENDING' ? 'UPI' : r,
          actorId,
          { upiReceived: r === 'UPI', at, cameBack },
        );
      }
      await AuditService.record(
        tx,
        actorId,
        'market-day.paper',
        'MarketDay',
        marketDayId,
        null,
        {
          car: route.name,
          handedOver: dto.orders.filter((o) => o.result !== 'NOT_COLLECTED')
            .length,
          walkInSales: value,
          stillToPay: r2(value - received),
        },
      );
      return this.closeCarTx(
        tx,
        marketDayId,
        routeId,
        {
          counts: dto.lines.map((x) => ({
            productId: x.productId,
            batchId: x.batchId,
            counted: x.counted,
          })),
          note: dto.note,
          uncollected: dto.uncollected,
        },
        actorId,
      );
    }, TX);
  }

  private async finishDay(tx: Tx, id: string, actorId: string) {
    // The Owner's dashboard flags a day that closed with a difference.
    const missing = (await marketDayLines(tx, id)).filter((l) => l.unaccounted);
    await tx.marketDay.update({ where: { id }, data: { status: 'CLOSED' } });
    await AuditService.record(
      tx,
      actorId,
      'market-day.status',
      'MarketDay',
      id,
      { status: 'LOCKED' },
      {
        status: 'CLOSED',
        ...(missing.length && {
          unaccounted: missing.map((l) => ({
            productId: l.productId,
            batchNumber: l.batchNumber,
            remaining: l.remaining,
          })),
        }),
      },
    );
  }

  async closeDay(id: string, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "public"."market_days" WHERE id = ${id} FOR UPDATE`;
      const day = await this.day(tx, id);
      this.notClosed(day.status);
      if (day.status === 'DRAFT')
        throw new ConflictException(
          'This market hasn’t started. Tap Start market first.',
        );
      const open = day.routes.filter((r) => !r.closedAt);
      if (open.length)
        throw new ConflictException(
          `Close ${open.map((r) => r.name).join(' and ')} first: count what came back.`,
        );
      await this.finishDay(tx, id, actorId);
    });
    return this.report(id);
  }

  async report(id: string) {
    await this.day(this.prisma, id);
    return marketDayReport(this.prisma, id);
  }
}
