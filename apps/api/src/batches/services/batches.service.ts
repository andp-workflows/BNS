import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { BatchRepository } from '../repositories/batch.repository';
import { ProductsService } from '../../products/services/products.service';

@Injectable()
export class BatchesService {
  constructor(
    private readonly batchRepository: BatchRepository,
    private readonly productsService: ProductsService,
  ) {}

  async createBatch(
    data: {
      productId: string;
      batchNumber: string;
      expiryDate: string;
      plannedQuantity: number;
      batchOwnerId: string;
    },
    actorId?: string,
  ) {
    const product = await this.batchRepository.findProductById(data.productId);

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Direct SKU batch (bought-in goods): the product must be active.
    await this.productsService.assertActiveProduct(data.productId);

    const batchOwner = await this.batchRepository.findUserById(
      data.batchOwnerId,
    );

    if (!batchOwner) {
      throw new NotFoundException('Batch owner not found');
    }

    const currentQuantity = 0;

    try {
      return await this.batchRepository.createBatch({
        productId: data.productId,
        batchNumber: data.batchNumber,
        expiryDate: new Date(data.expiryDate),
        plannedQuantity: data.plannedQuantity,
        currentQuantity,
        batchOwnerId: data.batchOwnerId,
        actorId,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Batch with this batch number already exists',
        );
      }

      throw error;
    }
  }

  async findAllBatches() {
    return await this.batchRepository.findAllBatches();
  }

  async findBatchById(id: string) {
    const batch = await this.batchRepository.findBatchById(id);

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    return batch;
  }

  async updateBatch(
    id: string,
    data: {
      productId?: string;
      batchNumber?: string;
      expiryDate?: string;
      plannedQuantity?: number;
      batchOwnerId?: string;
    },
    actorId?: string,
  ) {
    const batch = await this.batchRepository.findBatchById(id);

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    // Locks: a batch's product is fixed once it has history or comes from a
    // bulk batch; child batch numbers ("<code>/<sku>") are fixed.
    if (data.productId && data.productId !== batch.productId) {
      if (batch.bulkBatchId) {
        throw new ConflictException(
          'The product of a batch packed from a bulk batch cannot change',
        );
      }
      const deps = await this.batchRepository.countBatchDependencies(id);
      if (deps > 0) {
        throw new ConflictException(
          'The product cannot change once the batch has stock movements, sales, market stock or packing lines',
        );
      }
    }

    if (
      data.batchNumber &&
      data.batchNumber !== batch.batchNumber &&
      batch.bulkBatchId
    ) {
      throw new ConflictException(
        'The batch number of a batch packed from a bulk batch cannot change',
      );
    }

    if (data.productId) {
      const product = await this.batchRepository.findProductById(
        data.productId,
      );

      if (!product) {
        throw new NotFoundException('Product not found');
      }
    }

    if (data.batchOwnerId) {
      const batchOwner = await this.batchRepository.findUserById(
        data.batchOwnerId,
      );

      if (!batchOwner) {
        throw new NotFoundException('Batch owner not found');
      }
    }

    try {
      return await this.batchRepository.updateBatch(
        id,
        {
          productId: data.productId,
          batchNumber: data.batchNumber,
          expiryDate: data.expiryDate ? new Date(data.expiryDate) : undefined,
          plannedQuantity: data.plannedQuantity,
          batchOwnerId: data.batchOwnerId,
        },
        actorId,
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Batch with this batch number already exists',
        );
      }

      throw error;
    }
  }

  /** Lots packed from a bulk batch get stock only from that bulk batch (no double stock). */
  private async assertNotFromBulk(bulkBatchId: string | null) {
    if (!bulkBatchId) return;
    const code = await this.batchRepository.findBulkBatchCode(bulkBatchId);
    throw new ConflictException(
      `Stock for this lot comes from bulk batch ${code ?? bulkBatchId}; pack it there`,
    );
  }

  async createBatchProduction(
    batchId: string,
    data: {
      manufacturedQuantity: number;
      notes?: string;
    },
    actorId?: string,
  ) {
    if (
      !Number.isFinite(data.manufacturedQuantity) ||
      data.manufacturedQuantity <= 0
    ) {
      throw new BadRequestException(
        'Manufactured quantity must be greater than zero',
      );
    }

    const batch = await this.batchRepository.findBatchById(batchId);

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    await this.assertNotFromBulk(batch.bulkBatchId);

    return this.batchRepository.createBatchProduction({
      batchId,
      manufacturedQuantity: data.manufacturedQuantity,
      notes: data.notes,
      actorId,
    });
  }

  async packBatchProduction(
    batchId: string,
    productionId: string,
    packedQuantity: number,
    userId: string,
  ) {
    if (!Number.isFinite(packedQuantity) || packedQuantity <= 0) {
      throw new BadRequestException(
        'Packed quantity must be greater than zero',
      );
    }

    const batch = await this.batchRepository.findBatchById(batchId);

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    await this.assertNotFromBulk(batch.bulkBatchId);

    const user = await this.batchRepository.findUserById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.isActive) {
      throw new BadRequestException('User account is inactive');
    }

    return this.batchRepository.packBatchProduction({
      batchId,
      productionId,
      packedQuantity,
      userId,
    });
  }

  /**
   * R2 batch card. Owner = batchOwnerId (unchanged). Created by = audit
   * batch.create, or the bulk batch's creator for a child lot. Production and
   * packing who/when from the audit log (Krishna path) or PackingRun (bulk path).
   */
  async getBatchCard(id: string) {
    const d = await this.batchRepository.findBatchCardData(id);
    if (!d.batch) throw new NotFoundException('Batch not found');
    const after = (a: { after: unknown }) =>
      (a.after ?? {}) as Record<string, unknown>;
    const created = d.audit.find((a) => a.action === 'batch.create');
    const productionBy = new Map(
      d.audit
        .filter((a) => a.action === 'batch.production')
        .map((a) => [
          String(after(a).productionId),
          { by: a.actor, at: a.createdAt },
        ]),
    );
    const { batch } = d;
    return {
      batch: {
        id: batch.id,
        batchNumber: batch.batchNumber,
        product: batch.product,
        expiryDate: batch.expiryDate,
        currentQuantity: Number(batch.currentQuantity),
        bulkBatch: batch.bulkBatch
          ? { id: batch.bulkBatch.id, code: batch.bulkBatch.code }
          : null,
      },
      owner: batch.batchOwner,
      createdBy: created
        ? { by: created.actor, at: created.createdAt, source: 'batch' }
        : batch.bulkBatch
          ? {
              by: batch.bulkBatch.createdBy,
              at: batch.bulkBatch.createdAt,
              source: 'bulk',
            }
          : null,
      productions: d.productions.map((p) => ({
        id: p.id,
        manufacturedQuantity: Number(p.manufacturedQuantity),
        packedQuantity: Number(p.packedQuantity),
        recordedBy: productionBy.get(p.id)?.by ?? null,
        at: p.createdAt,
      })),
      packing: [
        ...d.audit
          .filter((a) => a.action === 'batch.pack')
          .map((a) => ({
            units: Number(after(a).packedQuantity),
            by: a.actor,
            at: a.createdAt,
            source: 'production',
          })),
        ...d.packingLines.map((l) => ({
          units: Number(l.units),
          by: l.packingRun.packedBy,
          at: l.packingRun.packedAt,
          source: 'bulk',
        })),
      ],
      rawMaterials: d.rawMaterials,
      movements: d.movements.map((m) => ({
        id: m.id,
        movementType: m.movementType,
        quantity: Number(m.quantity),
        note: m.note,
        by: m.user,
        at: m.createdAt,
      })),
    };
  }

  async findBatchProductions(batchId: string) {
    const batch = await this.batchRepository.findBatchById(batchId);

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    return this.batchRepository.findBatchProductions(batchId);
  }

  async getBatchStockSummary(batchId: string) {
    const summary = await this.batchRepository.getBatchStockSummary(batchId);

    if (!summary) {
      throw new NotFoundException('Batch not found');
    }

    return {
      ...summary,
      saleableStock: summary.isExpired ? 0 : summary.existingStockQuantity,
      stockReconciliationRequired: true,
    };
  }

  async getProductStockSummary() {
    const products = await this.batchRepository.getProductStockSummary();

    return products.map((product) => {
      const batches = product.batches.map((batch) => {
        const currentQuantity = Number(batch.currentQuantity);
        const isExpired = batch.expiryDate < new Date();

        return {
          ...batch,
          currentQuantity,
          isExpired,
          saleableStock: isExpired ? 0 : currentQuantity,
        };
      });

      return {
        productId: product.id,
        productName: product.productName,
        variantOrSize: product.variantOrSize,
        isActive: product.isActive,
        totalStock: Number(
          batches
            .reduce((total, batch) => total + batch.currentQuantity, 0)
            .toFixed(2),
        ),
        saleableStock: Number(
          batches
            .reduce((total, batch) => total + batch.saleableStock, 0)
            .toFixed(2),
        ),
        batches,
      };
    });
  }
}
