import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { StockMovementType } from '@prisma/client';

import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class BatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createBatch(data: {
    productId: string;
    batchNumber: string;
    expiryDate: Date;
    plannedQuantity: number;
    currentQuantity: number;
    batchOwnerId: string;
    actorId?: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.batch.create({
        data: {
          productId: data.productId,
          batchNumber: data.batchNumber,
          expiryDate: data.expiryDate,
          plannedQuantity: data.plannedQuantity,
          currentQuantity: data.currentQuantity,
          batchOwnerId: data.batchOwnerId,
        },
      });
      // R2: who created the lot (the batch owner may be someone else).
      await AuditService.record(
        tx,
        data.actorId,
        'batch.create',
        'Batch',
        batch.id,
        null,
        {
          batchNumber: batch.batchNumber,
          productId: batch.productId,
          batchOwnerId: batch.batchOwnerId,
        },
      );
      return batch;
    });
  }

  async findAllBatches() {
    return await this.prisma.batch.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        bulkBatch: { select: { id: true, code: true } },
      },
    });
  }

  async countBatchDependencies(id: string) {
    const [movements, sales, marketStocks, packingLines] = await Promise.all([
      this.prisma.stockMovement.count({ where: { batchId: id } }),
      this.prisma.sale.count({ where: { batchId: id } }),
      this.prisma.marketStock.count({ where: { batchId: id } }),
      this.prisma.packingRunLine.count({ where: { batchId: id } }),
    ]);
    return movements + sales + marketStocks + packingLines;
  }

  async findBulkBatchCode(id: string) {
    const bulk = await this.prisma.bulkBatch.findUnique({
      where: { id },
      select: { code: true },
    });
    return bulk?.code ?? null;
  }

  async findBatchById(id: string) {
    return await this.prisma.batch.findUnique({
      where: {
        id,
      },
    });
  }

  async findProductById(id: string) {
    return await this.prisma.product.findUnique({
      where: {
        id,
      },
    });
  }

  async findUserById(id: string) {
    return await this.prisma.user.findUnique({
      where: {
        id,
      },
    });
  }

  async updateBatch(
    id: string,
    data: {
      productId?: string;
      batchNumber?: string;
      expiryDate?: Date;
      plannedQuantity?: number;
      batchOwnerId?: string;
    },
    actorId?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.batch.findUniqueOrThrow({ where: { id } });
      const batch = await tx.batch.update({ where: { id }, data });
      await AuditService.record(
        tx,
        actorId,
        'batch.update',
        'Batch',
        id,
        before,
        batch,
        [
          'productId',
          'batchNumber',
          'expiryDate',
          'plannedQuantity',
          'batchOwnerId',
        ],
      );
      return batch;
    });
  }

  async createBatchProduction(data: {
    batchId: string;
    manufacturedQuantity: number;
    notes?: string;
    actorId?: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const production = await tx.batchProduction.create({
        data: {
          batchId: data.batchId,
          manufacturedQuantity: data.manufacturedQuantity,
          notes: data.notes,
        },
      });
      // R2: who recorded the production entry.
      await AuditService.record(
        tx,
        data.actorId,
        'batch.production',
        'Batch',
        data.batchId,
        null,
        {
          productionId: production.id,
          manufacturedQuantity: Number(production.manufacturedQuantity),
        },
      );
      return production;
    });
  }

  async findBatchProductionById(id: string) {
    return this.prisma.batchProduction.findUnique({
      where: { id },
      include: {
        batch: {
          select: {
            id: true,
            batchNumber: true,
            productId: true,
            expiryDate: true,
          },
        },
      },
    });
  }

  async packBatchProduction(data: {
    batchId: string;
    productionId: string;
    packedQuantity: number;
    userId: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const production = await tx.batchProduction.findFirst({
        where: {
          id: data.productionId,
          batchId: data.batchId,
        },
        include: {
          batch: {
            select: {
              id: true,
              batchNumber: true,
              productId: true,
              expiryDate: true,
            },
          },
        },
      });

      if (!production) {
        throw new BadRequestException(
          'Production record does not belong to this batch',
        );
      }

      const manufactured = Number(production.manufacturedQuantity);
      const alreadyPacked = Number(production.packedQuantity);
      const requested = data.packedQuantity;

      if (!Number.isFinite(requested) || requested <= 0) {
        throw new BadRequestException(
          'Packed quantity must be greater than zero',
        );
      }

      if (alreadyPacked + requested > manufactured) {
        throw new BadRequestException(
          `Cannot pack ${requested}. Remaining unpacked quantity is ${
            manufactured - alreadyPacked
          }.`,
        );
      }

      const updated = await tx.batchProduction.updateMany({
        where: {
          id: data.productionId,
          batchId: data.batchId,
          packedQuantity: production.packedQuantity,
        },
        data: {
          packedQuantity: {
            increment: requested,
          },
        },
      });

      if (updated.count !== 1) {
        throw new ConflictException(
          'Production quantity changed concurrently. Please retry.',
        );
      }

      const stockUpdated = await tx.batch.updateMany({
        where: {
          id: data.batchId,
          productId: production.batch.productId,
        },
        data: {
          currentQuantity: {
            increment: requested,
          },
        },
      });

      if (stockUpdated.count !== 1) {
        throw new BadRequestException('Unable to update batch stock');
      }

      const movement = await tx.stockMovement.create({
        data: {
          batchId: data.batchId,
          productId: production.batch.productId,
          userId: data.userId,
          movementType: StockMovementType.IN,
          quantity: requested,
          note: `Packed production ${data.productionId}`,
        },
      });

      // R2: who packed; stockMovementId links the IN movement so the activity
      // summary counts it once (as PACKING), not again as a stock update.
      await AuditService.record(
        tx,
        data.userId,
        'batch.pack',
        'Batch',
        data.batchId,
        null,
        {
          productionId: data.productionId,
          packedQuantity: requested,
          stockMovementId: movement.id,
        },
      );

      return tx.batchProduction.findUnique({
        where: {
          id: data.productionId,
        },
        include: {
          batch: {
            select: {
              id: true,
              batchNumber: true,
              productId: true,
              expiryDate: true,
            },
          },
        },
      });
    });
  }

  /** R2: everything the batch card shows, from the existing tables + audit. */
  async findBatchCardData(id: string) {
    const user = { select: { id: true, fullName: true, role: true } };
    const [batch, audit, productions, movements, rawMaterials, packingLines] =
      await Promise.all([
        this.prisma.batch.findUnique({
          where: { id },
          include: {
            product: {
              select: { id: true, productName: true, variantOrSize: true },
            },
            batchOwner: user,
            bulkBatch: {
              select: {
                id: true,
                code: true,
                createdAt: true,
                createdBy: user,
              },
            },
          },
        }),
        this.prisma.auditLog.findMany({
          where: {
            entityType: 'Batch',
            entityId: id,
            action: { in: ['batch.create', 'batch.production', 'batch.pack'] },
          },
          orderBy: { createdAt: 'asc' },
          include: { actor: user },
        }),
        this.prisma.batchProduction.findMany({
          where: { batchId: id },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.stockMovement.findMany({
          where: { batchId: id },
          orderBy: { createdAt: 'desc' },
          include: { user },
        }),
        this.prisma.rawMaterialReference.findMany({
          where: { batchId: id },
          orderBy: { createdAt: 'desc' },
          include: { createdBy: user },
        }),
        this.prisma.packingRunLine.findMany({
          where: { batchId: id },
          include: {
            packingRun: {
              select: { id: true, packedAt: true, packedBy: user },
            },
          },
          orderBy: { packingRun: { packedAt: 'asc' } },
        }),
      ]);
    return { batch, audit, productions, movements, rawMaterials, packingLines };
  }

  async findBatchProductions(batchId: string) {
    return this.prisma.batchProduction.findMany({
      where: { batchId },
      include: {
        batch: {
          select: {
            id: true,
            batchNumber: true,
            productId: true,
            expiryDate: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async getBatchStockSummary(batchId: string) {
    const batch = await this.prisma.batch.findUnique({
      where: { id: batchId },
      include: {
        productions: true,
      },
    });

    if (!batch) {
      return null;
    }

    const manufacturedQuantity = batch.productions.reduce(
      (total, production) => total + Number(production.manufacturedQuantity),
      0,
    );

    const packedQuantity = batch.productions.reduce(
      (total, production) => total + Number(production.packedQuantity),
      0,
    );

    const unpackedQuantity = Math.max(0, manufacturedQuantity - packedQuantity);

    return {
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      productId: batch.productId,
      expiryDate: batch.expiryDate,
      manufacturedQuantity,
      packedQuantity,
      unpackedQuantity,
      productionPackedQuantity: packedQuantity,
      existingStockQuantity: Number(batch.currentQuantity),
      isExpired: batch.expiryDate < new Date(),
    };
  }

  async getProductStockSummary() {
    return this.prisma.product.findMany({
      orderBy: {
        productName: 'asc',
      },
      select: {
        id: true,
        productName: true,
        variantOrSize: true,
        isActive: true,
        batches: {
          orderBy: {
            createdAt: 'desc',
          },
          select: {
            id: true,
            batchNumber: true,
            expiryDate: true,
            currentQuantity: true,
          },
        },
      },
    });
  }
}
