import { Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

type Tx = Prisma.TransactionClient | PrismaClient;
type Plain = Record<string, unknown>;

/** Field names that must never reach the audit log. */
const SECRET_FIELDS = new Set([
  'password',
  'tokenHash',
  'hashedRefreshToken',
  'refreshToken',
  'accessToken',
]);

/** JSON-safe value: Decimal → number, Date → ISO string. */
function plain(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Prisma.Decimal) return Number(value);
  if (
    typeof value === 'object' &&
    value !== null &&
    'toNumber' in value &&
    typeof value.toNumber === 'function'
  ) {
    return (value as { toNumber: () => number }).toNumber();
  }
  if (Array.isArray(value)) return value.map(plain);
  return value;
}

/**
 * Keep only fields whose value changed (optionally limited to `fields`), drop secrets.
 * Returns null/null when nothing changed.
 */
export function changedFields(
  before: Plain | null | undefined,
  after: Plain | null | undefined,
  fields?: string[],
): { before: Plain | null; after: Plain | null } {
  const keys = new Set<string>(
    fields ?? [...Object.keys(before ?? {}), ...Object.keys(after ?? {})],
  );
  const b: Plain = {};
  const a: Plain = {};
  for (const key of keys) {
    if (SECRET_FIELDS.has(key) || key === 'updatedAt' || key === 'createdAt') {
      continue;
    }
    const bv = plain(before?.[key]);
    const av = plain(after?.[key]);
    if (JSON.stringify(bv) === JSON.stringify(av)) continue;
    if (before) b[key] = bv;
    if (after) a[key] = av;
  }
  return {
    before: before && Object.keys(b).length ? b : null,
    after: after && Object.keys(a).length ? a : null,
  };
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Record one audit entry. Always call it with the SAME transaction client as the
   * change itself, so a rolled-back change leaves no log.
   */
  static async record(
    tx: Tx,
    actorId: string | null | undefined,
    action: string,
    entityType: string,
    entityId: string,
    before?: Plain | null,
    after?: Plain | null,
    fields?: string[],
  ) {
    if (!actorId) return null;
    const diff = changedFields(before ?? null, after ?? null, fields);
    // An update that changed nothing is not an event.
    if (before && after && !diff.before && !diff.after) return null;
    return tx.auditLog.create({
      data: {
        actorId,
        action,
        entityType,
        entityId,
        before: (diff.before ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        after: (diff.after ?? Prisma.JsonNull) as Prisma.InputJsonValue,
      },
    });
  }

  async list(query: {
    entityType?: string;
    entityId?: string;
    actorId?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;
    const where: Prisma.AuditLogWhereInput = {
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.actorId ? { actorId: query.actorId } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          actor: { select: { id: true, fullName: true, role: true } },
        },
      }),
    ]);
    return { items, total, page, pageSize };
  }
}
