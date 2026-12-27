import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';

import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ProductsService } from '../../products/services/products.service';
import {
  BulkWastageDto,
  CreateBulkBatchDto,
  ListBulkBatchesQueryDto,
  PackBulkBatchDto,
  UpdateBulkBatchDto,
} from './bulk-batch.dto';
import {
  PackProduct,
  capacityMessage,
  formatQty,
  planPackingRun,
  round2,
  unpackedOf,
} from './pack-math';

/**
 * Bulk batches = manufactured, unpacked finished product. Bulk is NEVER sellable
 * stock: only child Batch.currentQuantity (packs) is stock, which keeps the
 * existing Batch.productId + Batch.currentQuantity contract unchanged.
 */
const BULK_AUDIT_FIELDS = [
  'code',
  'formulationName',
  'unit',
  'manufacturedQuantity',
  'manufacturedAt',
  'expiryDate',
  'notes',
];

@Injectable()
export class BulkBatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly productsService: ProductsService,
  ) {}

  private summary(bulk: {
    manufacturedQuantity: unknown;
    packedQuantity: unknown;
    wastedQuantity: unknown;
    unit: string;
  }) {
    return {
      manufactured: Number(bulk.manufacturedQuantity),
      packed: Number(bulk.packedQuantity),
      wasted: Number(bulk.wastedQuantity),
      unpacked: unpackedOf(bulk),
      unit: bulk.unit,
    };
  }

  private async getBulkOr404(
    id: string,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const bulk = await db.bulkBatch.findUnique({ where: { id } });
    if (!bulk) throw new NotFoundException('Bulk batch not found');
    return bulk;
  }

  private async duplicateCode(code: string, excludeId?: string) {
    const existing = await this.prisma.bulkBatch.findUnique({
      where: { code },
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Bulk batch code ${code} is already used by "${existing.formulationName}"`,
      );
    }
  }

  async create(dto: CreateBulkBatchDto, userId: string) {
    const manufacturedAt = new Date(dto.manufacturedAt);
    const expiryDate = new Date(dto.expiryDate);
    if (!(expiryDate > manufacturedAt)) {
      throw new BadRequestException('expiryDate must be after manufacturedAt');
    }
    await this.duplicateCode(dto.code);

    try {
      const bulk = await this.prisma.$transaction(async (tx) => {
        const created = await tx.bulkBatch.create({
          data: {
            code: dto.code,
            formulationName: dto.formulationName,
            unit: dto.unit,
            manufacturedQuantity: dto.manufacturedQuantity,
            manufacturedAt,
            expiryDate,
            notes: dto.notes ?? null,
            createdById: userId,
          },
        });
        await AuditService.record(
          tx,
          userId,
          'bulk.create',
          'BulkBatch',
          created.id,
          null,
          created,
          BULK_AUDIT_FIELDS,
        );
        return created;
      });
      return { ...bulk, summary: this.summary(bulk) };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        await this.duplicateCode(dto.code);
      }
      throw error;
    }
  }

  async list(query: ListBulkBatchesQueryDto) {
    const q = query.q?.trim();
    const rows = await this.prisma.bulkBatch.findMany({
      where: q
        ? {
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              { formulationName: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {},
      orderBy: [{ manufacturedAt: 'desc' }, { createdAt: 'desc' }],
      include: { _count: { select: { packingRuns: true, skuBatches: true } } },
    });

    return rows
      .map((b) => ({ ...b, summary: this.summary(b) }))
      .filter((b) => (query.status === 'open' ? b.summary.unpacked > 0 : true));
  }

  async detail(id: string) {
    const bulk = await this.prisma.bulkBatch.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        skuBatches: {
          include: {
            product: true,
            packingRunLines: { select: { units: true } },
          },
        },
        packingRuns: {
          orderBy: { packedAt: 'desc' },
          include: {
            packedBy: { select: { id: true, fullName: true } },
            lines: { include: { product: true } },
          },
        },
        wastages: {
          orderBy: { createdAt: 'desc' },
          include: { recordedBy: { select: { id: true, fullName: true } } },
        },
      },
    });
    if (!bulk) throw new NotFoundException('Bulk batch not found');

    const { skuBatches, packingRuns, wastages, ...rest } = bulk;

    return {
      bulk: rest,
      summary: this.summary(bulk),
      skus: skuBatches
        .map((b) => ({
          productId: b.productId,
          sku: b.product.sku,
          name: b.product.productName,
          variant: b.product.variantOrSize,
          packWeight:
            b.product.packWeightValue === null
              ? null
              : Number(b.product.packWeightValue),
          packWeightUnit: b.product.packWeightUnit,
          unitsPacked: round2(
            b.packingRunLines.reduce((s, l) => s + Number(l.units), 0),
          ),
          currentStock: Number(b.currentQuantity),
          batchId: b.id,
          batchNumber: b.batchNumber,
        }))
        .sort((a, b) => (a.packWeight ?? 0) - (b.packWeight ?? 0)),
      runs: packingRuns.map((r) => ({
        id: r.id,
        packedAt: r.packedAt,
        packedBy: r.packedBy,
        notes: r.notes,
        lines: r.lines.map((l) => ({
          productId: l.productId,
          sku: l.product.sku,
          name: l.product.productName,
          variant: l.product.variantOrSize,
          units: Number(l.units),
          packWeightValue: Number(l.packWeightValue),
          bulkConsumed: Number(l.bulkConsumed),
        })),
      })),
      wastages: wastages.map((w) => ({
        id: w.id,
        quantity: Number(w.quantity),
        reason: w.reason,
        recordedBy: w.recordedBy,
        createdAt: w.createdAt,
      })),
    };
  }

  async update(id: string, dto: UpdateBulkBatchDto, userId: string) {
    const bulk = await this.getBulkOr404(id);
    const runCount = await this.prisma.packingRun.count({
      where: { bulkBatchId: id },
    });

    const identityChanged =
      (dto.code !== undefined && dto.code !== bulk.code) ||
      (dto.unit !== undefined && dto.unit !== bulk.unit) ||
      (dto.formulationName !== undefined &&
        dto.formulationName !== bulk.formulationName);
    if (identityChanged && runCount > 0) {
      throw new ConflictException(
        'Code, formulation and unit cannot change once packing has started',
      );
    }
    if (dto.code !== undefined && dto.code !== bulk.code) {
      await this.duplicateCode(dto.code, id);
    }

    const manufacturedAt = dto.manufacturedAt
      ? new Date(dto.manufacturedAt)
      : bulk.manufacturedAt;
    const expiryDate = dto.expiryDate
      ? new Date(dto.expiryDate)
      : bulk.expiryDate;
    if (!(expiryDate > manufacturedAt)) {
      throw new BadRequestException('expiryDate must be after manufacturedAt');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.manufacturedQuantity !== undefined) {
        // Atomic: never let manufactured drop below what is already packed + wasted.
        const changed = await tx.$executeRaw`
          UPDATE "public"."bulk_batches"
          SET "manufacturedQuantity" = ${dto.manufacturedQuantity}::numeric, "updatedAt" = now()
          WHERE id = ${id} AND "packedQuantity" + "wastedQuantity" <= ${dto.manufacturedQuantity}::numeric`;
        if (changed === 0) {
          const current = await this.getBulkOr404(id, tx);
          const used = round2(
            Number(current.packedQuantity) + Number(current.wastedQuantity),
          );
          throw new BadRequestException(
            `manufacturedQuantity cannot be below packed + wasted (${formatQty(used, current.unit)})`,
          );
        }
      }

      const updated = await tx.bulkBatch.update({
        where: { id },
        data: {
          code: dto.code,
          formulationName: dto.formulationName,
          unit: dto.unit,
          manufacturedAt: dto.manufacturedAt ? manufacturedAt : undefined,
          expiryDate: dto.expiryDate ? expiryDate : undefined,
          notes: dto.notes,
          updatedById: userId,
        },
      });

      if (dto.expiryDate) {
        await tx.batch.updateMany({
          where: { bulkBatchId: id },
          data: { expiryDate },
        });
      }

      await AuditService.record(
        tx,
        userId,
        'bulk.update',
        'BulkBatch',
        id,
        bulk,
        updated,
        BULK_AUDIT_FIELDS,
      );

      return { ...updated, summary: this.summary(updated) };
    });
  }

  async pack(id: string, dto: PackBulkBatchDto, userId: string) {
    const bulk = await this.getBulkOr404(id);

    // Active check through the shared product rule, then the full plan.
    const products = new Map<string, PackProduct>();
    for (const line of dto.lines) {
      if (products.has(line.productId)) continue;
      const product = await this.productsService.assertActiveProduct(
        line.productId,
      );
      products.set(product.id, product);
    }
    const plan = planPackingRun(
      bulk.unit,
      dto.lines,
      products,
      bulk.formulationName,
    );
    const packedAt = dto.packedAt ? new Date(dto.packedAt) : new Date();

    return this.prisma.$transaction(
      async (tx) => {
        // 1. Atomic capacity check: consume bulk only if enough is unpacked.
        const changed = await tx.$executeRaw`
          UPDATE "public"."bulk_batches"
          SET "packedQuantity" = "packedQuantity" + ${plan.total}::numeric, "updatedAt" = now()
          WHERE id = ${id}
            AND "manufacturedQuantity" - "packedQuantity" - "wastedQuantity" >= ${plan.total}::numeric`;
        if (changed === 0) {
          const current = await this.getBulkOr404(id, tx);
          throw new BadRequestException(
            capacityMessage(unpackedOf(current), plan.total, current.unit),
          );
        }

        // 2. The run, attributed to the caller.
        const run = await tx.packingRun.create({
          data: {
            bulkBatchId: id,
            packedById: userId,
            packedAt,
            notes: dto.notes ?? null,
          },
        });

        // 3. One child SKU batch per product (created once, topped up later).
        for (const line of plan.lines) {
          const child = await tx.batch.upsert({
            where: {
              bulkBatchId_productId: {
                bulkBatchId: id,
                productId: line.product.id,
              },
            },
            create: {
              batchNumber: `${bulk.code}/${line.product.sku}`,
              productId: line.product.id,
              bulkBatchId: id,
              expiryDate: bulk.expiryDate,
              plannedQuantity: 0,
              currentQuantity: 0,
              // Child-lot owner = the packer (unchanged rule). Creator, owner and packer can differ — flagged for Parth (TASK-10).
              batchOwnerId: userId,
            },
            update: {},
          });

          await tx.batch.update({
            where: { id: child.id },
            data: { currentQuantity: { increment: line.units } },
          });

          const movement = await tx.stockMovement.create({
            data: {
              batchId: child.id,
              productId: line.product.id,
              userId,
              movementType: StockMovementType.IN,
              quantity: line.units,
              note: `Packed from ${bulk.code} run ${run.id}`,
            },
          });

          await tx.packingRunLine.create({
            data: {
              packingRunId: run.id,
              productId: line.product.id,
              batchId: child.id,
              units: line.units,
              packWeightValue: line.packWeightValue,
              bulkConsumed: line.bulkConsumed,
              stockMovementId: movement.id,
            },
          });
        }

        await AuditService.record(
          tx,
          userId,
          'bulk.pack',
          'BulkBatch',
          id,
          null,
          {
            runId: run.id,
            packedAt: run.packedAt,
            total: plan.total,
            unit: bulk.unit,
            lines: plan.lines.map((l) => ({
              sku: l.product.sku,
              units: l.units,
              bulkConsumed: l.bulkConsumed,
            })),
          },
        );

        const after = await this.getBulkOr404(id, tx);
        return {
          runId: run.id,
          packedAt: run.packedAt,
          packedById: run.packedById,
          total: plan.total,
          summary: this.summary(after),
        };
      },
      { timeout: 20_000, maxWait: 20_000 },
    );
  }

  async recordWastage(id: string, dto: BulkWastageDto, userId: string) {
    const bulk = await this.getBulkOr404(id);

    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.$executeRaw`
        UPDATE "public"."bulk_batches"
        SET "wastedQuantity" = "wastedQuantity" + ${dto.quantity}::numeric, "updatedAt" = now()
        WHERE id = ${id}
          AND "manufacturedQuantity" - "packedQuantity" - "wastedQuantity" >= ${dto.quantity}::numeric`;
      if (changed === 0) {
        const current = await this.getBulkOr404(id, tx);
        throw new BadRequestException(
          `Only ${formatQty(unpackedOf(current), current.unit)} unpacked; cannot record ${formatQty(dto.quantity, current.unit)} wastage`,
        );
      }

      const wastage = await tx.bulkWastage.create({
        data: {
          bulkBatchId: id,
          quantity: dto.quantity,
          reason: dto.reason,
          recordedById: userId,
        },
      });
      await AuditService.record(
        tx,
        userId,
        'bulk.wastage',
        'BulkBatch',
        id,
        null,
        { quantity: dto.quantity, unit: bulk.unit, reason: dto.reason },
      );
      const after = await this.getBulkOr404(id, tx);
      return { wastage, summary: this.summary(after) };
    });
  }
}
