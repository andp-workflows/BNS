import { Prisma } from '@prisma/client';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** A plain date means that day in India (IST), the business's day. */
const dayStart = (d: string) =>
  new Date(DATE_ONLY.test(d) ? `${d}T00:00:00+05:30` : d);

/** createdAt filter for from/to; `to` is inclusive (a plain date covers the whole IST day). */
export function dateRange(
  from?: string,
  to?: string,
): Prisma.DateTimeFilter | undefined {
  if (!from && !to) return undefined;
  const range: Prisma.DateTimeFilter = {};
  if (from) range.gte = dayStart(from);
  if (to) {
    const end = dayStart(to);
    if (DATE_ONLY.test(to)) range.lt = new Date(end.getTime() + 864e5);
    else range.lte = end;
  }
  return range;
}
