import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { dateRange } from '../common/date-range';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateRawMaterialReferenceDto,
  ListRawMaterialReferencesDto,
} from './raw-materials.dto';

const INCLUDE = {
  createdBy: { select: { id: true, fullName: true, role: true } },
} as const;

/**
 * R1 (BRD 10.17): raw-material references on a stock lot or a bulk batch.
 * A reference only: it never touches stock. No edit/delete — a correction is a
 * new entry with a note.
 */
@Injectable()
export class RawMaterialsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateRawMaterialReferenceDto, actorId: string) {
    if (Boolean(dto.batchId) === Boolean(dto.bulkBatchId)) {
      throw new BadRequestException(
        'Give exactly one of batchId or bulkBatchId',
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
      return ref;
    });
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

  /** Distinct material names used before (autocomplete). */
  async materials() {
    const rows = await this.prisma.rawMaterialReference.findMany({
      distinct: ['materialName'],
      select: { materialName: true },
      orderBy: { materialName: 'asc' },
    });
    return rows.map((r) => r.materialName);
  }
}
