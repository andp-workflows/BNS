import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import { dateRange } from '../common/date-range';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateRawMaterialReferenceDto,
  ListRawMaterialReferencesDto,
} from './raw-materials.dto';
import { MaterialsService } from './materials.service';
import { convertUnit, materialKey, parseUnit, UNIT_LABEL } from './units';

const INCLUDE = {
  createdBy: { select: { id: true, fullName: true, role: true } },
} as const;

/**
 * R1 (BRD 10.17): raw-material references on a stock lot or a bulk batch.
 * It never touches product stock. TASK-26: it lowers the raw material's on hand
 * (worked out in MaterialsService). No edit/delete — a correction is a new entry
 * with a note, with a minus quantity when too much was recorded.
 */
@Injectable()
export class RawMaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly materialsService: MaterialsService,
  ) {}

  async create(dto: CreateRawMaterialReferenceDto, actorId: string) {
    if (Boolean(dto.batchId) === Boolean(dto.bulkBatchId)) {
      throw new BadRequestException(
        'Give exactly one of batchId or bulkBatchId',
      );
    }
    if ((dto.quantity ?? 0) < 0 && !dto.note) {
      throw new BadRequestException(
        'A minus quantity is a correction: add a note saying what it corrects',
      );
    }
    if (dto.batchId) {
      const exists = await this.prisma.batch.count({
        where: { id: dto.batchId },
      });
      if (!exists) throw new NotFoundException('Batch not found');
    } else {
      const exists = await this.prisma.bulkBatch.count({
        where: { id: dto.bulkBatchId },
      });
      if (!exists) throw new NotFoundException('Bulk batch not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const ref = await tx.rawMaterialReference.create({
        data: {
          batchId: dto.batchId ?? null,
          bulkBatchId: dto.bulkBatchId ?? null,
          materialName: dto.materialName,
          quantity: dto.quantity ?? null,
          unit: dto.unit || null,
          note: dto.note || null,
          createdById: actorId,
        },
        include: INCLUDE,
      });
      await AuditService.record(
        tx,
        actorId,
        'raw-material.reference',
        'RawMaterialReference',
        ref.id,
        null,
        {
          batchId: ref.batchId,
          bulkBatchId: ref.bulkBatchId,
          materialName: ref.materialName,
          quantity: ref.quantity === null ? null : Number(ref.quantity),
          unit: ref.unit,
        },
      );
      return { ...ref, warning: await this.warning(tx, dto) };
    });
  }

  /** A warning, never a block: more used than on hand, or a unit that cannot be counted. */
  private async warning(
    tx: Prisma.TransactionClient,
    dto: CreateRawMaterialReferenceDto,
  ): Promise<string | null> {
    if (!dto.quantity) return null;
    const m = await this.materialsService.byName(tx, dto.materialName);
    if (!m) return null;
    const unit = parseUnit(dto.unit);
    if (!unit || convertUnit(1, unit, m.unit) === null) {
      return `${m.name} is kept in ${UNIT_LABEL[m.unit]}, so this entry${dto.unit ? ` in "${dto.unit}"` : ' without a unit'} does not change its quantity on hand.`;
    }
    return dto.quantity > 0 && m.onHand < 0
      ? `This is more ${m.name} than is on hand: now ${m.onHand} ${UNIT_LABEL[m.unit]}. Record the arrival in Raw Materials if it is missing.`
      : null;
  }

  list(q: ListRawMaterialReferencesDto) {
    const createdAt = dateRange(q.from, q.to);
    return this.prisma.rawMaterialReference.findMany({
      where: {
        ...(q.batchId ? { batchId: q.batchId } : {}),
        ...(q.bulkBatchId ? { bulkBatchId: q.bulkBatchId } : {}),
        ...(createdAt ? { createdAt } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: INCLUDE,
    });
  }

  /** Material names for autocomplete: the Raw Materials list, and names used before. */
  async materials() {
    const [listed, used] = await Promise.all([
      this.prisma.rawMaterial.findMany({ select: { name: true } }),
      this.prisma.rawMaterialReference.findMany({
        distinct: ['materialName'],
        select: { materialName: true },
        orderBy: { materialName: 'asc' },
      }),
    ]);
    const names = new Map<string, string>();
    for (const n of [
      ...listed.map((m) => m.name),
      ...used.map((r) => r.materialName),
    ])
      if (!names.has(materialKey(n))) names.set(materialKey(n), n);
    return [...names.values()].sort((a, b) => a.localeCompare(b));
  }
}
