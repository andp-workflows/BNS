import { Prisma, PrismaClient, StockMovementType } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import { applyStockMovement } from './repositories/inventory.repository';

/**
 * TASK-13 WP-D (BRD 10.3, §13): opening-stock import from the CSV template.
 * Dry run first (row-by-row preview); confirm imports the OK / warning rows in
 * one transaction: a Batch per row (owner = the importing Owner) and an Owner
 * IN movement. A batch that already exists is refused, so re-running a file
 * imports nothing. The real file comes from Amrita's physical count (D50).
 */
export const OPENING_STOCK_HEADERS = [
  'sku',
  'batch_number',
  'expiry_date',
  'quantity',
  'note',
] as const;

export const OPENING_STOCK_TEMPLATE = `${OPENING_STOCK_HEADERS.join(',')}\nTEST-SKU-25G,LOT-2026-001,2027-06-30,24,counted on shelf A\n`;

export interface OpeningRow {
  line: number;
  sku: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number | null;
  note: string;
  status: 'OK' | 'WARNING' | 'ERROR';
  messages: string[];
  productId?: string;
}

/** Minimal CSV reader: commas, double-quoted fields, "" escapes, CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Row-by-row validation against the current database (no writes). */
export async function previewOpeningStock(
  db: Prisma.TransactionClient | PrismaClient,
  csv: string,
) {
  const table = parseCsv(csv);
  const header = (table[0] ?? []).map((h) => h.trim().toLowerCase());
  const missing = OPENING_STOCK_HEADERS.filter((h) => !header.includes(h));
  if (missing.length) {
    return {
      headerError: `Missing column(s): ${missing.join(', ')}. Use the template: ${OPENING_STOCK_HEADERS.join(', ')}`,
      rows: [] as OpeningRow[],
    };
  }
  const col = (r: string[], h: (typeof OPENING_STOCK_HEADERS)[number]) =>
    (r[header.indexOf(h)] ?? '').trim();
  const body = table.slice(1);
  const skus = [...new Set(body.map((r) => col(r, 'sku')))];
  const numbers = [...new Set(body.map((r) => col(r, 'batch_number')))];
  const [products, batches] = await Promise.all([
    db.product.findMany({
      where: { sku: { in: skus } },
      select: { id: true, sku: true, isActive: true },
    }),
    db.batch.findMany({
      where: { batchNumber: { in: numbers } },
      select: { batchNumber: true, productId: true },
    }),
  ]);
  const today = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
  const seen = new Set<string>();
  const rows = body.map((r, i): OpeningRow => {
    const messages: string[] = [];
    let error = false;
    const sku = col(r, 'sku');
    const batchNumber = col(r, 'batch_number');
    const expiryDate = col(r, 'expiry_date');
    const qtyText = col(r, 'quantity');
    const product = products.find((p) => p.sku === sku);
    if (!product) {
      messages.push(`Unknown SKU "${sku}"`);
      error = true;
    } else if (!product.isActive) {
      messages.push(`Product ${sku} is inactive`);
      error = true;
    }
    if (!batchNumber) {
      messages.push('Batch number is required');
      error = true;
    } else if (seen.has(batchNumber)) {
      messages.push('Batch number repeated in this file');
      error = true;
    } else {
      const existing = batches.find((b) => b.batchNumber === batchNumber);
      if (existing && product && existing.productId === product.id) {
        messages.push('Batch already exists (opening stock already imported)');
        error = true;
      } else if (existing) {
        messages.push('Batch number is already used for another product');
        error = true;
      }
    }
    seen.add(batchNumber);
    const validDate =
      DATE.test(expiryDate) &&
      !Number.isNaN(new Date(`${expiryDate}T00:00:00Z`).getTime()) &&
      new Date(`${expiryDate}T00:00:00Z`).toISOString().slice(0, 10) ===
        expiryDate;
    if (!validDate) {
      messages.push('Expiry date must be a real date as YYYY-MM-DD');
      error = true;
    }
    const quantity = qtyText === '' ? NaN : Number(qtyText);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      messages.push('Quantity must be a number above 0');
      error = true;
    }
    let warning = false;
    if (validDate && expiryDate < today) {
      messages.push(
        'Expiry date is in the past (the batch will show as expired)',
      );
      warning = true;
    }
    return {
      line: i + 2,
      sku,
      batchNumber,
      expiryDate,
      quantity: Number.isFinite(quantity) ? quantity : null,
      note: col(r, 'note'),
      status: error ? 'ERROR' : warning ? 'WARNING' : 'OK',
      messages,
      ...(product ? { productId: product.id } : {}),
    };
  });
  return { headerError: null as string | null, rows };
}

const summarise = (rows: OpeningRow[], imported = 0) => ({
  total: rows.length,
  ok: rows.filter((r) => r.status === 'OK').length,
  warnings: rows.filter((r) => r.status === 'WARNING').length,
  errors: rows.filter((r) => r.status === 'ERROR').length,
  imported,
});

/** Dry run (confirm = false) or import (confirm = true, one transaction). */
export async function importOpeningStock(
  db: PrismaClient,
  input: { csv: string; fileName: string; confirm: boolean; actorId: string },
) {
  if (!input.confirm) {
    const p = await previewOpeningStock(db, input.csv);
    return {
      dryRun: true,
      fileName: input.fileName,
      headerError: p.headerError,
      rows: p.rows,
      summary: summarise(p.rows),
    };
  }
  return db.$transaction(
    async (tx) => {
      // Validate again inside the transaction so a parallel import cannot slip through.
      const p = await previewOpeningStock(tx, input.csv);
      const importable = p.rows.filter((r) => r.status !== 'ERROR');
      const date = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
      for (const r of importable) {
        const batch = await tx.batch.create({
          data: {
            productId: r.productId!,
            batchNumber: r.batchNumber,
            expiryDate: new Date(`${r.expiryDate}T00:00:00Z`),
            plannedQuantity: r.quantity!,
            currentQuantity: 0,
            batchOwnerId: input.actorId,
          },
        });
        await applyStockMovement(tx, {
          batchId: batch.id,
          productId: r.productId!,
          userId: input.actorId,
          movementType: StockMovementType.IN,
          quantity: r.quantity!,
          note: `Opening stock import ${input.fileName} ${date}${r.note ? ` — ${r.note}` : ''}`,
        });
      }
      const summary = summarise(p.rows, importable.length);
      await AuditService.record(
        tx,
        input.actorId,
        'stock.opening_import',
        'Inventory',
        'opening-stock',
        null,
        { fileName: input.fileName, ...summary },
      );
      return {
        dryRun: false,
        fileName: input.fileName,
        headerError: p.headerError,
        rows: p.rows,
        summary,
      };
    },
    { timeout: 60_000 },
  );
}
