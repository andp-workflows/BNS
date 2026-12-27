import { Prisma } from '@prisma/client';

export function escapeCsvValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  let stringValue: string;

  if (typeof value === 'string') {
    stringValue = value;
  } else if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    stringValue = value.toString();
  } else if (value instanceof Date) {
    stringValue = value.toISOString();
  } else if (Prisma.Decimal.isDecimal(value)) {
    // JSON.stringify would put the number in quotes, and Excel would show them.
    stringValue = value.toString();
  } else {
    stringValue = JSON.stringify(value) ?? '';
  }

  if (
    stringValue.includes(',') ||
    stringValue.includes('"') ||
    stringValue.includes('\n') ||
    stringValue.includes('\r')
  ) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
}

export function createCsv(
  headers: string[],
  rows: Record<string, unknown>[],
): string {
  const headerLine = headers.map(escapeCsvValue).join(',');

  const dataLines = rows.map((row) =>
    headers.map((header) => escapeCsvValue(row[header])).join(','),
  );

  return [headerLine, ...dataLines].join('\n');
}
