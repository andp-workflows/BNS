import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, PackagingStatus } from '@prisma/client';

import { CreatePackagingDto } from '../dto/create-packaging.dto';
import { PackLineDto } from '../dto/update-packaging-status.dto';
import { PackagingRepository } from '../repositories/packaging.repository';

@Injectable()
export class PackagingService {
  constructor(private readonly packagingRepository: PackagingRepository) {}

  async create(createPackagingDto: CreatePackagingDto) {
    const existingPackaging = await this.packagingRepository.findByOrderId(
      createPackagingDto.orderId,
    );

    if (existingPackaging) {
      throw new ConflictException('Packaging already exists for this order');
    }

    // Verify that the order exists and is confirmed before packaging.
    const order = await this.packagingRepository.findOrderForPackaging(
      createPackagingDto.orderId,
    );

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== OrderStatus.CONFIRMED) {
      throw new BadRequestException(
        'Only confirmed orders can be sent for packaging',
      );
    }

    return this.packagingRepository.create({
      order: {
        connect: {
          id: createPackagingDto.orderId,
        },
      },
      notes: createPackagingDto.notes,
    });
  }

  async findAll() {
    return this.packagingRepository.findAll();
  }

  async findOne(id: string) {
    const packaging = await this.packagingRepository.findById(id);

    if (!packaging) {
      throw new NotFoundException('Packaging not found');
    }

    return packaging;
  }

  /**
   * TASK-13 WP-A: batches a packer may choose per product of the order —
   * unexpired, with stock, sorted by expiry for display only. Nothing is
   * pre-selected (FEFO automation is out of scope, D46).
   */
  async batchOptions(id: string) {
    const packaging = await this.findOne(id);
    const productIds = [
      ...new Set(packaging.order.items.map((i) => i.productId)),
    ];
    const batches = await this.packagingRepository.findPackableBatches(
      productIds,
      new Date(),
    );
    return productIds.map((productId) => {
      const item = packaging.order.items.find(
        (i) => i.productId === productId,
      )!;
      return {
        productId,
        productName: item.product.productName,
        variantOrSize: item.product.variantOrSize,
        ordered: packaging.order.items
          .filter((i) => i.productId === productId)
          .reduce((n, i) => n + Number(i.quantity), 0),
        batches: batches
          .filter((b) => b.productId === productId)
          .map((b) => ({
            batchId: b.id,
            batchNumber: b.batchNumber,
            expiryDate: b.expiryDate,
            currentQuantity: Number(b.currentQuantity),
          })),
      };
    });
  }

  async updateStatus(
    id: string,
    status: PackagingStatus,
    actorId?: string,
    lines?: PackLineDto[],
  ) {
    const packaging = await this.packagingRepository.findById(id);

    if (!packaging) {
      throw new NotFoundException('Packaging not found');
    }

    if (packaging.status === status) {
      if (status === PackagingStatus.PACKED) {
        throw new ConflictException('This order is already packed');
      }
      return packaging;
    }

    if (
      packaging.status === PackagingStatus.PACKED ||
      status !== PackagingStatus.PACKED
    ) {
      throw new BadRequestException(
        `Invalid packaging status transition: ${packaging.status} -> ${status}`,
      );
    }

    if (packaging.order.status !== OrderStatus.CONFIRMED) {
      throw new BadRequestException('Only confirmed orders can be packed');
    }

    if (!actorId) throw new BadRequestException('Packer is required');

    // TASK-13 WP-A: product + batch + quantity packed; stock leaves now (D18).
    if (!lines?.length) {
      throw new BadRequestException(
        'Choose the batch and quantity for every product before marking packed',
      );
    }
    const ordered = new Map<string, number>();
    for (const i of packaging.order.items)
      ordered.set(
        i.productId,
        Number(
          ((ordered.get(i.productId) ?? 0) + Number(i.quantity)).toFixed(2),
        ),
      );
    const packed = new Map<string, number>();
    for (const l of lines) {
      if (!ordered.has(l.productId)) {
        throw new BadRequestException(
          'A packed line is not part of this order',
        );
      }
      packed.set(l.productId, (packed.get(l.productId) ?? 0) + l.quantity);
    }
    for (const [productId, qty] of ordered) {
      const got = Number((packed.get(productId) ?? 0).toFixed(2));
      if (got !== qty) {
        const item = packaging.order.items.find(
          (i) => i.productId === productId,
        )!;
        throw new BadRequestException(
          `${item.product.productName} ${item.product.variantOrSize}: packed ${got}, ordered ${qty}`,
        );
      }
    }

    const legacy = await this.packagingRepository.countStockSales(
      packaging.orderId,
    );
    if (legacy > 0) {
      throw new ConflictException(
        'This order already has stock taken out by a recorded sale; it cannot be packed with batches',
      );
    }

    return this.packagingRepository.packWithStock({
      packagingId: id,
      order: {
        id: packaging.orderId,
        orderType: packaging.order.orderType,
        customerId: packaging.order.customerId,
      },
      actorId,
      lines,
      products: new Map(
        packaging.order.items.map((i) => [
          i.productId,
          `${i.product.productName} ${i.product.variantOrSize}`,
        ]),
      ),
    });
  }
}
