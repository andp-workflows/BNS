import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class InventoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createStockMovement(data: StockMovementInput) {
    return this.prisma.$transaction((tx) => applyStockMovement(tx, data));
  }

  async findAllStockMovements() {
    return this.prisma.stockMovement.findMany({
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findStockMovementsByBatchId(batchId: string) {
    return this.prisma.stockMovement.findMany({
      where: {
        batchId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findStockMovementById(id: string) {
    return this.prisma.stockMovement.findUnique({
      where: {
        id,
      },
    });
  }

  async findBatchById(id: string) {
    return this.prisma.batch.findUnique({
      where: {
        id,
      },
    });
  }

  async findProductById(id: string) {
    return this.prisma.product.findUnique({
      where: {
        id,
      },
    });
  }

  async findCustomerById(id: string) {
    return this.prisma.customer.findUnique({ where: { id } });
  }

  async findUserById(id: string) {
    return this.prisma.user.findUnique({
      where: {
        id,
      },
    });
  }
}

export interface StockMovementInput {
  batchId: string;
  productId: string;
  userId: string;
  movementType: StockMovementType;
  quantity: number;
  note?: string;
  customerId?: string;
}

/**
 * One stock movement inside the caller's transaction: checks, guarded batch
 * update (race-safe: the decrement only applies while stock >= quantity),
 * then the movement row. TASK-13 WP-A reuses it for order packing.
 */
export async function applyStockMovement(
  tx: Prisma.TransactionClient,
  data: StockMovementInput,
) {
  const batch = await tx.batch.findFirst({
    where: {
      id: data.batchId,
      productId: data.productId,
    },
    select: {
      id: true,
      expiryDate: true,
    },
  });

  if (!batch) {
    throw new BadRequestException('Batch is invalid');
  }

  const stockDecreasingTypes: StockMovementType[] = [
    StockMovementType.OUT,
    StockMovementType.GIFT,
    StockMovementType.SAMPLE,
  ];

  if (
    stockDecreasingTypes.includes(data.movementType) &&
    batch.expiryDate < new Date()
  ) {
    throw new BadRequestException(
      'Expired batches cannot be issued as saleable stock',
    );
  }

  const decreaseStockTypes: StockMovementType[] = [
    StockMovementType.OUT,
    StockMovementType.DAMAGE,
    StockMovementType.GIFT,
    StockMovementType.SAMPLE,
  ];

  const increaseStockTypes: StockMovementType[] = [
    StockMovementType.IN,
    StockMovementType.RETURN,
  ];

  if (decreaseStockTypes.includes(data.movementType)) {
    const result = await tx.batch.updateMany({
      where: {
        id: data.batchId,
        productId: data.productId,
        currentQuantity: {
          gte: data.quantity,
        },
      },
      data: {
        currentQuantity: {
          decrement: data.quantity,
        },
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException('Insufficient stock or batch is invalid');
    }
  } else if (increaseStockTypes.includes(data.movementType)) {
    const result = await tx.batch.updateMany({
      where: {
        id: data.batchId,
        productId: data.productId,
      },
      data: {
        currentQuantity: {
          increment: data.quantity,
        },
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException('Batch is invalid');
    }
  }

  return tx.stockMovement.create({
    data: {
      batchId: data.batchId,
      productId: data.productId,
      userId: data.userId,
      movementType: data.movementType,
      quantity: data.quantity,
      note: data.note,
      customerId: data.customerId ?? null,
    },
  });
}
