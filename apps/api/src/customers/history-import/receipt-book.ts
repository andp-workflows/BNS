import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

import ExcelJS from 'exceljs';
import { Prisma, PrismaClient } from '@prisma/client';

import { nameKey } from '../match';
import { cellValue } from './parser';

/**
 * Receipt-book history import (Customers Phase B data source).
 *
 * Sources: workbooks whose file name contains "INVESTMENT":
 *   - a workbook with an "HDFC" tab → that tab only
 *   - otherwise → every tab whose name contains "inves" (covers the "2021-INVESMENT" typo)
 * Year tabs are read before HDFC so the year tab is the "first" copy of a duplicate.
 *
 * Writes only HistoricalImport/HistoricalOrder (+ Customer find-or-create by exact name).
 * Never writes live orders, sales, stock or payments. No product lines.
 * Reports carry counts and row references only — no names or phones.
 */

export interface ReceiptCell {
  col: number;
  value: unknown;
  filled: boolean;
}

export interface DetectedReceipt {
  date: Date;
  receiptNo: number;
  amount: number;
  name: string | null;
  channel: string | null;
  giftNote: string | null;
  highlighted: boolean;
}

export interface ReceiptRow extends DetectedReceipt {
  file: string;
  tab: string;
  tabYear: number | null;
  rowNumber: number;
}

/** A visible background fill (not none, not white). */
export function isFilled(fill: unknown): boolean {
  const f = fill as {
    type?: string;
    pattern?: string;
    fgColor?: { argb?: string; theme?: number; indexed?: number };
  } | null;
  if (!f || f.type !== 'pattern' || !f.pattern || f.pattern === 'none') {
    return false;
  }
  const c = f.fgColor ?? {};
  if (c.argb) return !/^(FF)?FFFFFF$/i.test(c.argb);
  if (c.indexed !== undefined) return c.indexed !== 64 && c.indexed !== 9;
  return c.theme !== undefined && c.theme !== 0;
}

const isText = (v: unknown): v is string =>
  typeof v === 'string' && v.trim() !== '';
const hasLetter = (v: string) => /\p{L}/u.test(v);

/**
 * Scan one row left to right for: date | receipt no (int 1000-99999) | amount (>0) | name.
 * The name cell may be empty (flag "no-name") but must not hold a number or non-letter text.
 * Next text cell after the name = channel; any of the next 3 cells containing "gift" = giftNote.
 * Only the FIRST match per row is returned.
 */
export function detectReceipt(cells: ReceiptCell[]): DetectedReceipt | null {
  const byCol = new Map(cells.map((c) => [c.col, c]));
  const sorted = [...cells].sort((a, b) => a.col - b.col);

  for (const a of sorted) {
    if (!(a.value instanceof Date) || Number.isNaN(a.value.getTime())) continue;
    const b = byCol.get(a.col + 1);
    const c = byCol.get(a.col + 2);
    const d = byCol.get(a.col + 3);
    if (
      !b ||
      typeof b.value !== 'number' ||
      !Number.isInteger(b.value) ||
      b.value < 1000 ||
      b.value > 99999
    ) {
      continue;
    }
    if (!c || typeof c.value !== 'number' || !(c.value > 0)) continue;

    let name: string | null = null;
    if (d) {
      if (!isText(d.value) || !hasLetter(d.value)) continue;
      name = d.value.replace(/\s+/g, ' ').trim();
    }

    const after = sorted.filter((x) => x.col > a.col + 3);
    const channelCell = after.find((x) => isText(x.value));
    const giftCell = after
      .filter((x) => x.col <= a.col + 6)
      .find((x) => isText(x.value) && /gift/i.test(x.value));

    return {
      date: a.value,
      receiptNo: b.value,
      amount: Math.round(c.value * 100) / 100,
      name,
      channel:
        channelCell && channelCell !== giftCell
          ? String(channelCell.value).trim()
          : null,
      giftNote: giftCell ? String(giftCell.value).trim() : null,
      highlighted: [a, b, d].some((x) => x?.filled),
    };
  }
  return null;
}

export function tabYear(tab: string): number | null {
  const m = /(20\d\d)/.exec(tab);
  return m ? Number(m[1]) : null;
}

/** Row-level flags derived from the receipt alone. */
export function rowFlags(
  r: {
    date: Date;
    amount: number;
    name: string | null;
    highlighted: boolean;
    tabYear: number | null;
  },
  now = new Date(),
): string[] {
  const flags: string[] = [];
  const y = r.date.getUTCFullYear();
  if (r.tabYear !== null) {
    if (Math.abs(y - r.tabYear) > 1) flags.push('suspicious-date');
  } else if (y < 2016 || y > now.getUTCFullYear()) {
    flags.push('suspicious-date');
  }
  if (r.amount > 50000) flags.push('large-amount');
  if (!r.name) flags.push('no-name');
  if (r.highlighted) flags.push('highlighted-in-sheet');
  return flags;
}

/** Identity of one receipt across tabs: the same number, date and amount. */
export const receiptKey = (r: {
  receiptNo: number;
  date: Date;
  amount: number;
}) =>
  `${r.receiptNo}|${r.date.toISOString().slice(0, 10)}|${r.amount.toFixed(2)}`;

export interface DedupeResult {
  kept: (ReceiptRow & { flags: string[] })[];
  duplicates: { row: ReceiptRow; keptRef: string }[];
}

const refOf = (r: { file: string; tab: string; rowNumber: number }) =>
  `${r.file}!${r.tab}!R${r.rowNumber}`;

/**
 * Cross-tab dedupe: a receipt with the same number+date+amount in another tab is the
 * SAME receipt → keep the first, add "also-in:<tab>" to it. Rows that reuse a receipt
 * number with a different date/amount are all kept and flagged "receipt-no-reused".
 * Repeats inside one tab are never merged (they are separate entries in the book).
 */
export function dedupeReceipts(rows: ReceiptRow[]): DedupeResult {
  const kept: (ReceiptRow & { flags: string[] })[] = [];
  const duplicates: { row: ReceiptRow; keptRef: string }[] = [];
  const byKey = new Map<string, ReceiptRow & { flags: string[] }>();

  for (const row of rows) {
    const key = receiptKey(row);
    const first = byKey.get(key);
    if (first && first.tab !== row.tab) {
      const tag = `also-in:${row.tab}`;
      if (!first.flags.includes(tag)) first.flags.push(tag);
      duplicates.push({ row, keptRef: refOf(first) });
      continue;
    }
    const entry = { ...row, flags: rowFlags(row) };
    kept.push(entry);
    if (!first) byKey.set(key, entry);
  }

  const byNo = new Map<number, (ReceiptRow & { flags: string[] })[]>();
  kept.forEach((r) => {
    if (!byNo.has(r.receiptNo)) byNo.set(r.receiptNo, []);
    byNo.get(r.receiptNo)!.push(r);
  });
  for (const list of byNo.values()) {
    if (list.length > 1) {
      list.forEach((r) => {
        if (!r.flags.includes('receipt-no-reused'))
          r.flags.push('receipt-no-reused');
      });
    }
  }
  return { kept, duplicates };
}

/** Which tabs of a workbook hold receipts. */
export function receiptTabs(sheetNames: string[]): string[] {
  const hdfc = sheetNames.find((n) => n.trim().toUpperCase() === 'HDFC');
  if (hdfc) return [hdfc];
  return sheetNames.filter((n) => /inves/i.test(n));
}

/** Ledger tabs (2016-2021) start with DATE | OPENING BALANCE | EXPENSE | DEPOSIT | BALANCE | DETAILS. */
function ledgerEndColumn(ws: ExcelJS.Worksheet): number {
  for (let r = 1; r <= 3; r++) {
    let found = 0;
    ws.getRow(r).eachCell({ includeEmpty: false }, (cell, col) => {
      if (
        !found &&
        /OPENING BALANCE/i.test(String(cellValue(cell.value) ?? ''))
      ) {
        found = col;
      }
    });
    if (found) return found + 4;
  }
  return 0;
}

function rawValue(v: unknown): unknown {
  if (v instanceof Date) return v;
  if (v && typeof v === 'object' && 'result' in v) {
    return rawValue(v.result);
  }
  return cellValue(v);
}

export function parseReceiptWorksheet(
  ws: ExcelJS.Worksheet,
  file: string,
): ReceiptRow[] {
  const tab = ws.name.trim();
  const skipTo = ledgerEndColumn(ws);
  const year = tabYear(tab);
  const out: ReceiptRow[] = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const cells: ReceiptCell[] = [];
    ws.getRow(r).eachCell({ includeEmpty: false }, (cell, col) => {
      if (col <= skipTo) return;
      const value = rawValue(cell.value);
      if (value === null || value === undefined || value === '') return;
      cells.push({ col, value, filled: isFilled(cell.fill) });
    });
    const hit = detectReceipt(cells);
    if (hit) out.push({ ...hit, file, tab, tabYear: year, rowNumber: r });
  }
  return out;
}

// ---------------------------------------------------------------- import

export interface ReceiptImportSummary {
  mode: 'preview' | 'commit';
  files: {
    file: string;
    status: 'ok' | 'already imported' | 'error';
    error?: string;
    tabs: { tab: string; receipts: number; duplicatesOfEarlierTab: number }[];
    inserted: number;
  }[];
  receiptsDetected: number;
  receiptsKept: number;
  duplicatesAcrossTabs: number;
  totalsByYear: Record<string, number>;
  giftNotes: number;
  highlighted: number;
  flags: Record<string, number>;
  customersCreated: number;
  customersLinked: number;
  ambiguousNames: number;
  inserted: number;
  needsReview: Record<string, string[]>;
  reportPath?: string;
}

type Db = PrismaClient | Prisma.TransactionClient;

interface Candidate {
  id: string;
  key: string;
}

async function resolveByName(
  db: Db,
  name: string | null,
  virtual: Candidate[],
  mode: 'preview' | 'commit',
  createdById: string | null,
): Promise<{ id: string | null; flag: string | null; created: boolean }> {
  if (!name) return { id: null, flag: null, created: false };
  const key = nameKey(name);
  const first = key.split(' ')[0];
  const dbRows = await db.customer.findMany({
    where: {
      mergedIntoId: null,
      customerName: { contains: first, mode: 'insensitive' },
    },
    select: { id: true, customerName: true },
  });
  const matches = [
    ...dbRows.filter((c) => nameKey(c.customerName) === key).map((c) => c.id),
    ...virtual.filter((v) => v.key === key).map((v) => v.id),
  ];
  const unique = [...new Set(matches)];
  if (unique.length === 1) {
    return { id: unique[0], flag: 'linked-by-name', created: false };
  }

  const flag = unique.length > 1 ? 'ambiguous-name' : 'new-customer';
  if (mode === 'commit') {
    const c = await db.customer.create({
      data: {
        customerName: name,
        notes:
          unique.length > 1
            ? '[receipt book: same name as other customers — review for duplicates]'
            : '[created from receipt book]',
        createdById,
      },
    });
    return { id: c.id, flag, created: true };
  }
  const id = `preview-rb-${virtual.length + 1}`;
  virtual.push({ id, key });
  return { id, flag, created: true };
}

export async function runReceiptBookImport(options: {
  prisma: PrismaClient;
  dir: string;
  mode: 'preview' | 'commit';
  reportDir?: string | null;
  createdById?: string | null;
}): Promise<ReceiptImportSummary> {
  const all = (await fs.readdir(options.dir)).filter(
    (f) => /\.xlsx$/i.test(f) && /investment/i.test(f) && !f.startsWith('~$'),
  );

  // Read every workbook first (read-only), year-tab workbooks before HDFC.
  const books: {
    file: string;
    sha: string;
    rows: ReceiptRow[];
    hasHdfc: boolean;
    error?: string;
    tabs: string[];
  }[] = [];
  for (const file of all) {
    const buffer = await fs.readFile(path.join(options.dir, file));
    const sha = createHash('sha256').update(buffer).digest('hex');
    try {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
      const tabs = receiptTabs(wb.worksheets.map((w) => w.name));
      const rows = tabs.flatMap((t) =>
        parseReceiptWorksheet(
          wb.worksheets.find((w) => w.name === t)!,
          file,
        ),
      );
      books.push({
        file,
        sha,
        rows,
        tabs: tabs.map((t) => t.trim()),
        hasHdfc: tabs.some((t) => t.trim().toUpperCase() === 'HDFC'),
      });
    } catch (error) {
      books.push({
        file,
        sha,
        rows: [],
        tabs: [],
        hasHdfc: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  books.sort(
    (a, b) =>
      Number(a.hasHdfc) - Number(b.hasHdfc) || a.file.localeCompare(b.file),
  );

  const allRows = books.flatMap((b) => b.rows);
  const { kept, duplicates } = dedupeReceipts(allRows);

  const summary: ReceiptImportSummary = {
    mode: options.mode,
    files: [],
    receiptsDetected: allRows.length,
    receiptsKept: kept.length,
    duplicatesAcrossTabs: duplicates.length,
    totalsByYear: {},
    giftNotes: kept.filter((r) => r.giftNote).length,
    highlighted: kept.filter((r) => r.highlighted).length,
    flags: {},
    customersCreated: 0,
    customersLinked: 0,
    ambiguousNames: 0,
    inserted: 0,
    needsReview: {
      'highlighted-in-sheet': [],
      'suspicious-date': [],
      'large-amount': [],
      'no-name': [],
      'receipt-no-reused': [],
      'ambiguous-name': [],
    },
  };
  for (const r of kept) {
    const y = String(r.date.getUTCFullYear());
    summary.totalsByYear[y] =
      Math.round(((summary.totalsByYear[y] ?? 0) + r.amount) * 100) / 100;
  }

  const virtual: Candidate[] = [];
  const keptByFile = new Map<string, typeof kept>();
  kept.forEach((r) => {
    if (!keptByFile.has(r.file)) keptByFile.set(r.file, []);
    keptByFile.get(r.file)!.push(r);
  });

  for (const book of books) {
    const fileRows = keptByFile.get(book.file) ?? [];
    const result: ReceiptImportSummary['files'][number] = {
      file: book.file,
      status: book.error ? 'error' : 'ok',
      error: book.error,
      tabs: book.tabs.map((t) => ({
        tab: t,
        receipts: book.rows.filter((r) => r.tab === t).length,
        duplicatesOfEarlierTab: duplicates.filter(
          (d) => d.row.file === book.file && d.row.tab === t,
        ).length,
      })),
      inserted: 0,
    };
    summary.files.push(result);
    if (book.error) continue;

    const existing = await options.prisma.historicalImport.findUnique({
      where: { sourceSha256: book.sha },
    });
    if (existing) {
      result.status = 'already imported';
      continue;
    }

    const handle = async (db: Db) => {
      const resolved: {
        row: (typeof kept)[number];
        customerId: string | null;
        flags: string[];
      }[] = [];
      for (const row of fileRows) {
        const c = await resolveByName(
          db,
          row.name,
          virtual,
          options.mode,
          options.createdById ?? null,
        );
        const flags = [...row.flags];
        if (c.flag) flags.push(c.flag);
        if (c.created) summary.customersCreated++;
        else if (c.id) summary.customersLinked++;
        if (c.flag === 'ambiguous-name') summary.ambiguousNames++;
        resolved.push({ row, customerId: c.id, flags });
      }
      return resolved;
    };

    if (options.mode === 'preview') {
      const resolved = await handle(options.prisma);
      collectFlags(summary, resolved);
      continue;
    }

    await options.prisma.$transaction(
      async (tx) => {
        const resolved = await handle(tx);
        collectFlags(summary, resolved);
        const dates = fileRows.map((r) => r.date.getTime());
        const imp = await tx.historicalImport.create({
          data: {
            sourceFile: book.file,
            sourceSha256: book.sha,
            marketName: 'Receipt book',
            marketDate: new Date(
              dates.length ? Math.min(...dates) : Date.now(),
            ),
            status: 'COMMITTED',
            rowCount: fileRows.length,
            importedById: options.createdById ?? null,
          },
        });
        for (const { row, customerId, flags } of resolved) {
          const sourceRef = refOf(row);
          const dup = await tx.historicalOrder.findUnique({
            where: { sourceRef },
            select: { id: true },
          });
          if (dup) continue;
          await tx.historicalOrder.create({
            data: {
              importId: imp.id,
              customerId,
              sourceRef,
              sourceType: 'RECEIPT_BOOK',
              receiptNo: String(row.receiptNo),
              channel: row.channel,
              giftNote: row.giftNote,
              flags,
              marketName: row.channel ?? 'Receipt book',
              marketDate: row.date,
              rawCustomerName: row.name,
              totalAmount: row.amount,
              paymentMode: 'UNKNOWN',
              // A receipt was issued → PAID, unless the cells are highlighted (meaning to be confirmed).
              paymentStatus: row.highlighted ? 'UNKNOWN' : 'PAID',
              totalMismatch: false,
            },
          });
          result.inserted++;
          summary.inserted++;
        }
      },
      { timeout: 600_000, maxWait: 30_000 },
    );
  }

  if (options.reportDir) {
    await fs.mkdir(options.reportDir, { recursive: true });
    const reportPath = path.join(
      options.reportDir,
      options.mode === 'preview'
        ? 'receipt-book-preview.md'
        : 'receipt-book-commit.md',
    );
    await fs.writeFile(
      reportPath,
      renderReceiptReport(summary, duplicates),
      'utf8',
    );
    summary.reportPath = reportPath;
  }
  return summary;
}

function collectFlags(
  summary: ReceiptImportSummary,
  resolved: { row: ReceiptRow; flags: string[] }[],
) {
  for (const { row, flags } of resolved) {
    for (const f of flags) {
      const key = f.startsWith('also-in:') ? 'also-in-other-tab' : f;
      summary.flags[key] = (summary.flags[key] ?? 0) + 1;
      if (summary.needsReview[f]) summary.needsReview[f].push(refOf(row));
    }
  }
}

const inr = (n: number) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function renderReceiptReport(
  s: ReceiptImportSummary,
  duplicates: { row: ReceiptRow; keptRef: string }[],
): string {
  const l: string[] = [];
  l.push(`# Receipt-book import — ${s.mode}`);
  l.push('');
  l.push(`Generated: ${new Date().toISOString()}`);
  l.push(
    s.mode === 'preview'
      ? 'Mode: PREVIEW — nothing was written to the database.'
      : 'Mode: COMMIT — one transaction per workbook.',
  );
  l.push('Row references only (file!tab!R<row>); no names or phone numbers.');
  l.push('');
  l.push('## Totals');
  l.push('');
  l.push('| Measure | Value |');
  l.push('| --- | --- |');
  l.push(`| Receipt rows detected | ${s.receiptsDetected} |`);
  l.push(
    `| Same receipt in two tabs (counted once) | ${s.duplicatesAcrossTabs} |`,
  );
  l.push(`| Receipts kept | ${s.receiptsKept} |`);
  l.push(`| Gift notes | ${s.giftNotes} |`);
  l.push(`| Highlighted in sheet (PAID → UNKNOWN) | ${s.highlighted} |`);
  l.push(`| Customers linked by exact name | ${s.customersLinked} |`);
  l.push(`| Customers created | ${s.customersCreated} |`);
  l.push(`| …of which same name as several customers | ${s.ambiguousNames} |`);
  if (s.mode === 'commit')
    l.push(`| Historical orders inserted | ${s.inserted} |`);
  l.push('');
  l.push('## Per workbook / tab');
  l.push('');
  l.push(
    '| Workbook | Tab | Receipts | Duplicates of an earlier tab | Status |',
  );
  l.push('| --- | --- | --- | --- | --- |');
  for (const f of s.files) {
    for (const t of f.tabs) {
      l.push(
        `| ${f.file} | ${t.tab} | ${t.receipts} | ${t.duplicatesOfEarlierTab} | ${f.status}${f.error ? `: ${f.error}` : ''} |`,
      );
    }
    if (!f.tabs.length)
      l.push(
        `| ${f.file} | — | 0 | 0 | ${f.status}${f.error ? `: ${f.error}` : ''} |`,
      );
  }
  l.push('');
  l.push('## ₹ by receipt year (kept receipts)');
  l.push('');
  l.push('| Year | Amount |');
  l.push('| --- | --- |');
  Object.keys(s.totalsByYear)
    .sort()
    .forEach((y) => l.push(`| ${y} | ${inr(s.totalsByYear[y])} |`));
  l.push('');
  l.push('## Flags');
  l.push('');
  l.push('| Flag | Rows |');
  l.push('| --- | --- |');
  Object.keys(s.flags)
    .sort()
    .forEach((f) => l.push(`| ${f} | ${s.flags[f]} |`));
  l.push('');
  l.push('## Needs review (row references)');
  l.push('');
  for (const [flag, refs] of Object.entries(s.needsReview)) {
    l.push(`### ${flag} (${refs.length})`);
    l.push('');
    l.push(refs.length ? refs.join(', ') : 'None.');
    l.push('');
  }
  l.push(`### Duplicates across tabs (${duplicates.length})`);
  l.push('');
  l.push(
    duplicates.length
      ? duplicates.map((d) => `${refOf(d.row)} = ${d.keptRef}`).join(', ')
      : 'None.',
  );
  l.push('');
  return l.join('\n');
}
