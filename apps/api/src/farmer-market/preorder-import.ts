import { promises as fs } from 'fs';
import path from 'path';

import ExcelJS from 'exceljs';
import { PrismaClient } from '@prisma/client';

import {
  cellValue,
  parseProductHeader,
} from '../customers/history-import/parser';
import { normalizePhone } from '../customers/phone';
import { normalizeProductKey } from '../products/product-key';
import { createMarketOrderTx } from './repositories/farmer-market.repository';

/**
 * F9: import pre-orders from the Google Form export ("Form Responses 1":
 * Timestamp, Name, Contact Number, Pick-Up Point, product columns "[Label: ₹price]").
 * Product columns map to a Product by normalized name + size; unmatched columns are
 * reported, never guessed. Creates PRE_ORDER orders + items (customer linked by
 * phone) into a DRAFT market day. Idempotent per (market day, row timestamp + phone):
 * the form timestamp becomes the order's createdAt.
 * Reports carry counts and column labels only — no names or phones.
 */

export interface PreorderImportSummary {
  mode: 'preview' | 'commit';
  files: number;
  rowsRead: number;
  rowsWithItems: number;
  rowsWithoutItems: number;
  ordersNew: number;
  ordersAlreadyImported: number;
  itemsNew: number;
  matchedColumns: number;
  unmatchedColumns: string[];
  reportPath?: string;
}

const FORM_SHEET = /^form responses 1$/i;

function text(v: unknown): string {
  const c = cellValue(v);
  return c === null ? '' : String(c).trim();
}

function timestampOf(v: unknown): Date | null {
  if (v instanceof Date) return v;
  const raw = (v as { result?: unknown } | null)?.result ?? v;
  if (raw instanceof Date) return raw;
  const d = new Date(text(raw));
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function runPreorderImport(options: {
  prisma: PrismaClient;
  dir: string;
  marketDayId: string;
  mode: 'preview' | 'commit';
  userId?: string | null;
  reportDir?: string | null;
}): Promise<PreorderImportSummary> {
  const { prisma, marketDayId } = options;
  const day = await prisma.marketDay.findUnique({ where: { id: marketDayId } });
  if (!day) throw new Error('Market day not found');
  if (day.status !== 'DRAFT') {
    throw new Error(
      `Pre-orders can only be imported into a DRAFT market day (this one is ${day.status})`,
    );
  }
  const userId =
    options.userId ??
    (
      await prisma.user.findFirst({
        where: { role: 'ADMIN', isActive: true },
        orderBy: { createdAt: 'asc' },
      })
    )?.id;
  if (!userId) throw new Error('No active Owner to record the import as');

  const products = await prisma.product.findMany({
    select: { id: true, normalizedKey: true, isActive: true },
  });
  const byKey = new Map(products.map((p) => [p.normalizedKey, p]));

  const summary: PreorderImportSummary = {
    mode: options.mode,
    files: 0,
    rowsRead: 0,
    rowsWithItems: 0,
    rowsWithoutItems: 0,
    ordersNew: 0,
    ordersAlreadyImported: 0,
    itemsNew: 0,
    matchedColumns: 0,
    unmatchedColumns: [],
  };

  const files = (await fs.readdir(options.dir)).filter(
    (f) => /\.xlsx$/i.test(f) && !f.startsWith('~$'),
  );

  for (const file of files) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(path.join(options.dir, file)); // read-only
    const ws = wb.worksheets.find((w) => FORM_SHEET.test(w.name.trim()));
    if (!ws) continue;
    summary.files++;

    const header = (ws.getRow(1).values as unknown[]) ?? [];
    const col = { ts: -1, name: -1, phone: -1 };
    const productCols: { index: number; productId: string }[] = [];
    header.forEach((h, i) => {
      const label = text(h);
      const low = label.toLowerCase();
      if (col.ts < 0 && low === 'timestamp') col.ts = i;
      else if (col.name < 0 && low === 'name') col.name = i;
      else if (col.phone < 0 && /contact/.test(low)) col.phone = i;
      else {
        const parsed = parseProductHeader(label);
        if (!parsed) return;
        const key = normalizeProductKey(
          parsed.parsedFamily,
          parsed.parsedSize ?? '',
        );
        const product = byKey.get(key);
        if (product && product.isActive) {
          productCols.push({ index: i, productId: product.id });
        } else {
          summary.unmatchedColumns.push(`${file}: ${label}`);
        }
      }
    });
    summary.matchedColumns += productCols.length;

    for (let r = 2; r <= ws.rowCount; r++) {
      const values = (ws.getRow(r).values as unknown[]) ?? [];
      if (values.every((v) => cellValue(v) === null)) continue;
      const createdAt = timestampOf(values[col.ts]);
      if (!createdAt) continue;
      summary.rowsRead++;

      const items = productCols
        .map((c) => ({
          productId: c.productId,
          quantity: Number(text(values[c.index])),
        }))
        .filter((i) => Number.isFinite(i.quantity) && i.quantity > 0);
      if (!items.length) {
        summary.rowsWithoutItems++;
        continue;
      }
      summary.rowsWithItems++;

      const phoneRaw = text(values[col.phone]) || undefined;
      const name =
        text(values[col.name]) ||
        (normalizePhone(phoneRaw)
          ? `Pre-order ${normalizePhone(phoneRaw)!.slice(-4)}`
          : 'Pre-order');

      const existing = await prisma.farmerMarketOrder.findFirst({
        where: {
          marketDayId,
          orderType: 'PRE_ORDER',
          createdAt,
          customerPhone: phoneRaw ?? null,
        },
        select: { id: true },
      });
      if (existing) {
        summary.ordersAlreadyImported++;
        continue;
      }

      summary.ordersNew++;
      summary.itemsNew += items.length;
      if (options.mode === 'preview') continue;

      await prisma.$transaction(async (tx) => {
        const order = await createMarketOrderTx(tx, {
          marketDayId,
          userId,
          orderType: 'PRE_ORDER',
          customerName: name,
          customerPhone: phoneRaw,
          createdAt,
        });
        // TASK-21 WP-C: each line keeps the product price at import time.
        const prices = new Map(
          (
            await tx.product.findMany({
              where: { id: { in: items.map((i) => i.productId) } },
              select: { id: true, sellingPrice: true },
            })
          ).map((p) => [p.id, p.sellingPrice]),
        );
        await tx.farmerMarketOrderItem.createMany({
          data: items.map((i) => ({
            orderId: order.id,
            ...i,
            unitPrice: prices.get(i.productId) ?? null,
          })),
        });
      });
    }
  }

  if (options.reportDir) {
    await fs.mkdir(options.reportDir, { recursive: true });
    const reportPath = path.join(
      options.reportDir,
      `preorders-${options.mode}.md`,
    );
    const l = [
      `# Pre-order import — ${options.mode}`,
      '',
      'Counts only; no names or phone numbers.',
      '',
      '| Measure | Value |',
      '| --- | --- |',
      `| Form files read | ${summary.files} |`,
      `| Rows read | ${summary.rowsRead} |`,
      `| Rows with items | ${summary.rowsWithItems} |`,
      `| Rows without any matched item | ${summary.rowsWithoutItems} |`,
      `| Orders new | ${summary.ordersNew} |`,
      `| Orders already imported | ${summary.ordersAlreadyImported} |`,
      `| Items new | ${summary.itemsNew} |`,
      `| Product columns matched | ${summary.matchedColumns} |`,
      `| Product columns NOT matched (not imported) | ${summary.unmatchedColumns.length} |`,
      '',
      '## Unmatched product columns',
      '',
      ...(summary.unmatchedColumns.length
        ? summary.unmatchedColumns.map((u) => `- ${u}`)
        : ['None.']),
      '',
    ];
    await fs.writeFile(reportPath, l.join('\n'), 'utf8');
    summary.reportPath = reportPath;
  }
  return summary;
}
