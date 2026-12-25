import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RawMaterial, RawMaterialUnit } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateRawMaterialDto,
  ListReceiptsDto,
  ReceiveRawMaterialDto,
} from './materials.dto';
import {
  convertUnit,
  materialKey,
  parseUnit,
  round5,
  UNIT_LABEL,
} from './units';

type Tx = Prisma.TransactionClient;

/** Today in India, as YYYY-MM-DD. */
export const todayIst = () =>
  new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

function calendarDay(text: string): Date {
  const d = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== text)
    throw new BadRequestException(`${text} is not a real date`);
  return d;
}

/**
 * TASK-26 (D108): raw materials that arrive. On hand = received − used on batches
 * (raw_material_references with the same name, units converted). Never product stock, no costs.
 * Receipts are never edited: a mistake is corrected by a minus quantity with a note.
 */
@Injectable()
export class MaterialsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Materials with received, used, on hand (in the material's own unit) and the last arrival. */
  async list(search?: string) {
    const materials = await this.prisma.rawMaterial.findMany({
      where: search?.trim()
        ? { nameKey: { contains: materialKey(search) } }
        : {},
      orderBy: { name: 'asc' },
    });
    return this.withOnHand(this.prisma, materials);
  }

  async withOnHand(tx: Tx, materials: RawMaterial[]) {
    if (!materials.length) return [];
    const [received, used] = await Promise.all([
      tx.rawMaterialReceipt.groupBy({
        by: ['materialId', 'unit'],
        where: { materialId: { in: materials.map((m) => m.id) } },
        _sum: { quantity: true },
        _max: { receivedOn: true },
      }),
      tx.rawMaterialReference.groupBy({
        by: ['materialName', 'unit'],
        where: { quantity: { not: null } },
        _sum: { quantity: true },
        _count: { _all: true },
      }),
    ]);
    const usedBy = new Map<string, typeof used>();
    for (const u of used) {
      const k = materialKey(u.materialName);
      usedBy.set(k, [...(usedBy.get(k) ?? []), u]);
    }
    return materials.map((m) => {
      let inQty = 0;
      let outQty = 0;
      let notCounted = 0;
      let last: Date | null = null;
      for (const r of received) {
        if (r.materialId !== m.id) continue;
        inQty += convertUnit(Number(r._sum.quantity), r.unit, m.unit) ?? 0;
        if (r._max.receivedOn && (!last || r._max.receivedOn > last))
          last = r._max.receivedOn;
      }
      for (const u of usedBy.get(m.nameKey) ?? []) {
        const unit = parseUnit(u.unit);
        const q = unit && convertUnit(Number(u._sum.quantity), unit, m.unit);
        if (q === null) notCounted += u._count._all;
        else outQty += q;
      }
      return {
        id: m.id,
        name: m.name,
        unit: m.unit,
        received: round5(inQty),
        used: round5(outQty),
        onHand: round5(inQty - outQty),
        /** Batch entries whose unit cannot be converted to this material's unit. */
        notCounted,
        lastReceivedOn: last ? last.toISOString().slice(0, 10) : null,
      };
    });
  }

  /** The material with this name and its on hand, or null when it is not on the list. */
  async byName(tx: Tx, name: string) {
    const m = await tx.rawMaterial.findUnique({
      where: { nameKey: materialKey(name) },
    });
    return m ? (await this.withOnHand(tx, [m]))[0] : null;
  }

  async create(dto: CreateRawMaterialDto, actorId: string) {
    try {
      return await this.prisma.$transaction((tx) =>
        this.add(tx, dto.name, dto.unit, actorId),
      );
    } catch (e) {
      if (isDuplicate(e))
        throw new ConflictException(`${dto.name} is already on the list`);
      throw e;
    }
  }

  private async add(
    tx: Tx,
    name: string,
    unit: RawMaterialUnit,
    actorId: string,
  ) {
    const clean = name.trim().replace(/\s+/g, ' ');
    const m = await tx.rawMaterial.create({
      data: {
        name: clean,
        nameKey: materialKey(name),
        unit,
        createdById: actorId,
      },
    });
    await AuditService.record(
      tx,
      actorId,
      'raw-material.create',
      'RawMaterial',
      m.id,
      null,
      { name: m.name, unit: UNIT_LABEL[m.unit] },
    );
    return m;
  }

  /** Record an arrival; a new name is added to the list in the same step. */
  async receive(dto: ReceiveRawMaterialDto, actorId: string) {
    if (Boolean(dto.materialId) === Boolean(dto.materialName))
      throw new BadRequestException(
        'Choose a material, or type the name of a new one',
      );
    if (dto.quantity < 0 && !dto.note)
      throw new BadRequestException(
        'A minus quantity is a correction: add a note saying what it corrects',
      );
    const day = dto.receivedOn ?? todayIst();
    const receivedOn = calendarDay(day);
    if (day > todayIst())
      throw new BadRequestException(
        'The date received cannot be in the future',
      );

    const run = () =>
      this.prisma.$transaction(async (tx) => {
        const material = dto.materialId
          ? await tx.rawMaterial.findUnique({ where: { id: dto.materialId } })
          : ((await tx.rawMaterial.findUnique({
              where: { nameKey: materialKey(dto.materialName!) },
            })) ?? (await this.add(tx, dto.materialName!, dto.unit, actorId)));
        if (!material) throw new NotFoundException('Raw material not found');
        if (convertUnit(1, dto.unit, material.unit) === null)
          throw new BadRequestException(
            `${material.name} is kept in ${UNIT_LABEL[material.unit]}; ${UNIT_LABEL[dto.unit]} cannot be converted to it`,
          );
        const receipt = await tx.rawMaterialReceipt.create({
          data: {
            materialId: material.id,
            quantity: dto.quantity,
            unit: dto.unit,
            receivedOn,
            supplier: dto.supplier || null,
            note: dto.note || null,
            createdById: actorId,
          },
        });
        await AuditService.record(
          tx,
          actorId,
          'raw-material.receive',
          'RawMaterialReceipt',
          receipt.id,
          null,
          {
            material: material.name,
            quantity: dto.quantity,
            unit: UNIT_LABEL[dto.unit],
            receivedOn: day,
            supplier: receipt.supplier,
            note: receipt.note,
          },
        );
        return {
          id: receipt.id,
          material: (await this.withOnHand(tx, [material]))[0],
        };
      });
    try {
      return await run();
    } catch (e) {
      // Two people added the same new material at the same moment: it exists now.
      if (isDuplicate(e)) return run();
      throw e;
    }
  }

  async receipts(q: ListReceiptsDto) {
    const rows = await this.prisma.rawMaterialReceipt.findMany({
      where: {
        ...(q.materialId ? { materialId: q.materialId } : {}),
        ...(q.from || q.to
          ? {
              receivedOn: {
                ...(q.from ? { gte: calendarDay(q.from) } : {}),
                ...(q.to ? { lte: calendarDay(q.to) } : {}),
              },
            }
          : {}),
      },
      orderBy: [{ receivedOn: 'desc' }, { createdAt: 'desc' }],
      include: {
        material: { select: { name: true } },
        createdBy: { select: { fullName: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      receivedOn: r.receivedOn.toISOString().slice(0, 10),
      materialId: r.materialId,
      material: r.material.name,
      quantity: Number(r.quantity),
      unit: r.unit,
      supplier: r.supplier,
      note: r.note,
      recordedBy: r.createdBy.fullName,
    }));
  }
}

const isDuplicate = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
