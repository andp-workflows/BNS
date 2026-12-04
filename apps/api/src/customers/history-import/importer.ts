import { createHash } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

import ExcelJS from 'exceljs';
import { Prisma, PrismaClient } from '@prisma/client';

import {
  MatchCandidate,
  decideMatch,
  loadCandidates,
  nameKey,
  sharesPhoneNote,
} from '../match';
import { normalizePhone } from '../phone';
import {
  ParsedRow,
  ParsedSheet,
  SKIPPED_NO_BILLING_SHEET,
  findHorizontalSheet,
  parseFileName,
  parseWorksheet,
} from './parser';

/**
 * Historical import. Writes ONLY HistoricalImport / HistoricalOrder /
 * HistoricalOrderLine (+ Customer find-or-create). Never touches live orders,
 * sales, stock movements or payments. HistoricalOrderLine.productId stays NULL
 * in Phase A. Source .xlsx files are only read, never modified.
 *
 * Reports contain counts and row references (file + row) only: no names, no phones.
 */

export type ImportMode = 'preview' | 'commit';
type PayStatus = 'PAID' | 'PENDING' | 'UNKNOWN';

export interface FileResult {
  file: string;
  marketName: string | null;
  marketDate: string | null;
  sheetName: string | null;
  status: 'ok' | 'already imported' | 'skipped' | 'error';
  skipReason?: string;
  error?: string;
  dataRows: number;
  anonymousRows: number;
  skippedTotalsRows: number;
  customersToCreate: number;
  customersMatched: number;
  sharedPhoneFlags: number;
  mismatches: { sourceRef: string; total: number; lineSum: number }[];
  paymentCounts: Record<PayStatus, number>;
  paymentSums: Record<PayStatus, number>;
  unparsedHeaders: string[];
  invalidPhoneRefs: string[];
  pendingRefs: string[];
  unknownRefs: string[];
  sharedPhoneRefs: string[];
  inserted: { orders: number; lines: number; customers: number };
}

export interface PossibleDuplicate {
  /** Row references (file!R<row>) of rows that share a name but carry different phones. */
  refs: string[];
  distinctPhones: number;
}

export interface ImportSummary {
  mode: ImportMode;
  files: FileResult[];
  possibleDuplicates: PossibleDuplicate[];
  totals: {
    files: number;
    filesAlreadyImported: number;
    filesSkipped: number;
    filesWithErrors: number;
    dataRows: number;
    anonymousRows: number;
    customersToCreate: number;
    customersMatched: number;
    sharedPhoneFlags: number;
    possibleDuplicates: number;
    mismatches: number;
    invalidPhones: number;
    unparsedHeaders: number;
    paymentCounts: Record<PayStatus, number>;
    paymentSums: Record<PayStatus, number>;
    inserted: { orders: number; lines: number; customers: number };
  };
  reportPath?: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const ref = (file: string, row: number) => `${file}!R${row}`;

function emptyFile(file: string): FileResult {
  return {
    file,
    marketName: null,
    marketDate: null,
    sheetName: null,
    status: 'ok',
    dataRows: 0,
    anonymousRows: 0,
    skippedTotalsRows: 0,
    customersToCreate: 0,
    customersMatched: 0,
    sharedPhoneFlags: 0,
    mismatches: [],
    paymentCounts: { PAID: 0, PENDING: 0, UNKNOWN: 0 },
    paymentSums: { PAID: 0, PENDING: 0, UNKNOWN: 0 },
    unparsedHeaders: [],
    invalidPhoneRefs: [],
    pendingRefs: [],
    unknownRefs: [],
    sharedPhoneRefs: [],
    inserted: { orders: 0, lines: 0, customers: 0 },
  };
}

type Db = PrismaClient | Prisma.TransactionClient;

/**
 * Resolve each row's customer. In preview mode, created customers are kept in
 * memory (virtual) so later rows in the same run can match them.
 */
async function resolveCustomer(
  db: Db,
  row: ParsedRow,
  virtual: MatchCandidate[],
  mode: ImportMode,
  createdById: string | null,
): Promise<{ customerId: string | null; created: boolean; flagged: boolean }> {
  if (row.anonymous) {
    return { customerId: null, created: false, flagged: false };
  }

  const phoneNormalized = normalizePhone(row.contact);
  const name =
    row.name ??
    (phoneNormalized ? `Walk-in ${phoneNormalized.slice(-4)}` : 'Walk-in');

  const dbCandidates = await loadCandidates(db, { name, phoneNormalized });
  const decision = decideMatch([...dbCandidates, ...virtual], {
    name,
    phoneNormalized,
  });

  if (decision.kind === 'link') {
    return { customerId: decision.customerId, created: false, flagged: false };
  }

  const oldest = decision.sharesPhoneWith[0];
  let id: string;
  if (mode === 'commit') {
    const created = await db.customer.create({
      data: {
        customerName: name,
        phone: row.contact,
        phoneNormalized,
        notes: oldest ? sharesPhoneNote(oldest.id) : null,
        createdById,
      },
    });
    id = created.id;
  } else {
    id = `preview-${virtual.length + 1}`;
    virtual.push({
      id,
      customerName: name,
      phoneNormalized,
      createdAt: new Date(Date.now() + virtual.length),
    });
  }
  return { customerId: id, created: true, flagged: Boolean(oldest) };
}

/** Workbook-level decision: billing sheet found, or skip (pre-order form only). */
export function chooseBillingSheet<T extends { name: string }>(
  sheets: T[],
): { sheet: T } | { skip: string } {
  const sheet = findHorizontalSheet(sheets);
  return sheet ? { sheet } : { skip: SKIPPED_NO_BILLING_SHEET };
}

async function processFile(
  prisma: PrismaClient,
  filePath: string,
  mode: ImportMode,
  virtual: MatchCandidate[],
  nameToPhones: Map<string, Map<string, string[]>>,
  createdById: string | null,
): Promise<FileResult> {
  const file = path.basename(filePath);
  const result = emptyFile(file);

  const meta = parseFileName(file);
  if (!meta) {
    result.status = 'error';
    result.error = 'File name does not match "ERP <Market> <D-M-YYYY>.xlsx"';
    return result;
  }
  result.marketName = meta.marketName;
  result.marketDate = meta.marketDate.toISOString().slice(0, 10);

  // Read-only: the buffer is parsed in memory; the source file is never written.
  const buffer = await fs.readFile(filePath);
  const sha = createHash('sha256').update(buffer).digest('hex');

  let parsed: ParsedSheet;
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    const choice = chooseBillingSheet(workbook.worksheets);
    if ('skip' in choice) {
      result.status = 'skipped';
      result.skipReason = choice.skip;
      return result;
    }
    parsed = parseWorksheet(choice.sheet);
  } catch (error) {
    result.status = 'error';
    result.error = error instanceof Error ? error.message : String(error);
    return result;
  }

  result.sheetName = parsed.sheetName;
  result.unparsedHeaders = parsed.unparsedHeaders;
  result.skippedTotalsRows = parsed.skippedTotalsRows;
  result.dataRows = parsed.rows.length;

  for (const row of parsed.rows) {
    const r = ref(file, row.rowNumber);
    if (row.anonymous) result.anonymousRows++;
    result.paymentCounts[row.paymentStatus]++;
    result.paymentSums[row.paymentStatus] = round2(
      result.paymentSums[row.paymentStatus] + row.total,
    );
    if (row.paymentStatus === 'PENDING') result.pendingRefs.push(r);
    if (row.paymentStatus === 'UNKNOWN') result.unknownRefs.push(r);
    if (row.contact && !normalizePhone(row.contact)) {
      result.invalidPhoneRefs.push(r);
    }
    if (row.totalMismatch) {
      result.mismatches.push({
        sourceRef: r,
        total: row.total,
        lineSum: row.lineSum,
      });
    }
    if (!row.anonymous && row.name) {
      const key = nameKey(row.name);
      const phone = normalizePhone(row.contact) ?? '(no valid phone)';
      if (!nameToPhones.has(key)) nameToPhones.set(key, new Map());
      const byPhone = nameToPhones.get(key)!;
      if (!byPhone.has(phone)) byPhone.set(phone, []);
      byPhone.get(phone)!.push(r);
    }
  }

  const existing = await prisma.historicalImport.findUnique({
    where: { sourceSha256: sha },
  });
  if (existing) {
    result.status = 'already imported';
    return result;
  }

  const handleRows = async (db: Db) => {
    const orders: { row: ParsedRow; customerId: string | null }[] = [];
    for (const row of parsed.rows) {
      const resolved = await resolveCustomer(
        db,
        row,
        virtual,
        mode,
        createdById,
      );
      if (resolved.created) result.customersToCreate++;
      else if (resolved.customerId) result.customersMatched++;
      if (resolved.flagged) {
        result.sharedPhoneFlags++;
        result.sharedPhoneRefs.push(ref(file, row.rowNumber));
      }
      orders.push({ row, customerId: resolved.customerId });
    }
    return orders;
  };

  if (mode === 'preview') {
    await handleRows(prisma);
    return result;
  }

  await prisma.$transaction(
    async (tx) => {
      const orders = await handleRows(tx);
      const imp = await tx.historicalImport.create({
        data: {
          sourceFile: file,
          sourceSha256: sha,
          marketName: meta.marketName,
          marketDate: meta.marketDate,
          status: 'COMMITTED',
          rowCount: parsed.rows.length,
          importedById: createdById,
        },
      });

      for (const { row, customerId } of orders) {
        const sourceRef = `${file}!horizontal!R${row.rowNumber}`;
        const already = await tx.historicalOrder.findUnique({
          where: { sourceRef },
          select: { id: true },
        });
        if (already) continue;

        await tx.historicalOrder.create({
          data: {
            importId: imp.id,
            customerId,
            sourceRef,
            marketName: meta.marketName,
            marketDate: meta.marketDate,
            pickUpPoint: row.pickUpPoint,
            rawCustomerName: row.name,
            rawPhone: row.contact,
            totalAmount: row.total,
            paymentRaw: row.paymentRaw,
            paymentMode: row.paymentMode,
            paymentStatus: row.paymentStatus,
            totalMismatch: row.totalMismatch,
            lines: {
              create: row.lines.map((l) => ({
                rawProductLabel: l.rawProductLabel,
                parsedFamily: l.parsedFamily,
                parsedSize: l.parsedSize,
                unitPrice: l.unitPrice,
                quantity: l.quantity,
                lineTotal: l.lineTotal,
                productId: null,
              })),
            },
          },
        });
        result.inserted.orders++;
        result.inserted.lines += row.lines.length;
      }
      result.inserted.customers = result.customersToCreate;
    },
    { timeout: 300_000, maxWait: 30_000 },
  );

  return result;
}

export async function runHistoryImport(options: {
  prisma: PrismaClient;
  dir: string;
  mode: ImportMode;
  reportDir?: string | null;
  createdById?: string | null;
}): Promise<ImportSummary> {
  const entries = (await fs.readdir(options.dir))
    .filter((f) => /.xlsx$/i.test(f) && !f.startsWith('~$'))
    // Receipt-book workbooks ("... INVESTMENT ...") are a different source (--source receipt-book).
    .filter((f) => !/investment/i.test(f))
    .sort();

  const virtual: MatchCandidate[] = [];
  const nameToPhones = new Map<string, Map<string, string[]>>();
  const files: FileResult[] = [];

  for (const f of entries) {
    files.push(
      await processFile(
        options.prisma,
        path.join(options.dir, f),
        options.mode,
        virtual,
        nameToPhones,
        options.createdById ?? null,
      ),
    );
  }

  const possibleDuplicates: PossibleDuplicate[] = [...nameToPhones.values()]
    .filter((byPhone) => byPhone.size > 1)
    .map((byPhone) => ({
      refs: [...byPhone.values()].flat(),
      distinctPhones: byPhone.size,
    }));

  const sum = (pick: (f: FileResult) => number) =>
    files.reduce((s, f) => s + pick(f), 0);
  const counted = files.filter(
    (f) => f.status === 'ok' || f.status === 'already imported',
  );
  const pay = (k: PayStatus, what: 'paymentCounts' | 'paymentSums') =>
    round2(counted.reduce((s, f) => s + f[what][k], 0));

  const summary: ImportSummary = {
    mode: options.mode,
    files,
    possibleDuplicates,
    totals: {
      files: files.length,
      filesAlreadyImported: files.filter((f) => f.status === 'already imported')
        .length,
      filesSkipped: files.filter((f) => f.status === 'skipped').length,
      filesWithErrors: files.filter((f) => f.status === 'error').length,
      dataRows: sum((f) => f.dataRows),
      anonymousRows: sum((f) => f.anonymousRows),
      customersToCreate: sum((f) => f.customersToCreate),
      customersMatched: sum((f) => f.customersMatched),
      sharedPhoneFlags: sum((f) => f.sharedPhoneFlags),
      possibleDuplicates: possibleDuplicates.length,
      mismatches: sum((f) => f.mismatches.length),
      invalidPhones: sum((f) => f.invalidPhoneRefs.length),
      unparsedHeaders: sum((f) => f.unparsedHeaders.length),
      paymentCounts: {
        PAID: pay('PAID', 'paymentCounts'),
        PENDING: pay('PENDING', 'paymentCounts'),
        UNKNOWN: pay('UNKNOWN', 'paymentCounts'),
      },
      paymentSums: {
        PAID: pay('PAID', 'paymentSums'),
        PENDING: pay('PENDING', 'paymentSums'),
        UNKNOWN: pay('UNKNOWN', 'paymentSums'),
      },
      inserted: {
        orders: sum((f) => f.inserted.orders),
        lines: sum((f) => f.inserted.lines),
        customers: sum((f) => f.inserted.customers),
      },
    },
  };

  if (options.reportDir) {
    await fs.mkdir(options.reportDir, { recursive: true });
    const reportPath = path.join(
      options.reportDir,
      options.mode === 'preview' ? 'import-preview.md' : 'import-commit.md',
    );
    await fs.writeFile(reportPath, renderReport(summary), 'utf8');
    summary.reportPath = reportPath;
  }

  return summary;
}

const inr = (n: number) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function refList(lines: string[], title: string, refs: string[]) {
  lines.push(`### ${title} (${refs.length})`);
  lines.push('');
  if (!refs.length) lines.push('None.');
  else lines.push(refs.join(', '));
  lines.push('');
}

export function renderReport(s: ImportSummary): string {
  const t = s.totals;
  const lines: string[] = [];
  lines.push(`# Historical import — ${s.mode}`);
  lines.push('');
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push(
    s.mode === 'preview'
      ? 'Mode: PREVIEW — nothing was written to the database.'
      : 'Mode: COMMIT — one transaction per file.',
  );
  lines.push(
    'Row references only (file!R<row>); this report contains no names or phone numbers.',
  );
  lines.push('');
  lines.push('## Totals');
  lines.push('');
  lines.push('| Measure | Value |');
  lines.push('| --- | --- |');
  lines.push(`| Files read | ${t.files} |`);
  lines.push(`| Files already imported | ${t.filesAlreadyImported} |`);
  lines.push(`| Files skipped (no billing sheet) | ${t.filesSkipped} |`);
  lines.push(`| Files with errors | ${t.filesWithErrors} |`);
  lines.push(`| Data rows | ${t.dataRows} |`);
  lines.push(`| Anonymous rows | ${t.anonymousRows} |`);
  lines.push(`| Customers to create | ${t.customersToCreate} |`);
  lines.push(`| Customers matched | ${t.customersMatched} |`);
  lines.push(
    `| Possible duplicates: same name, different phones | ${t.possibleDuplicates} |`,
  );
  lines.push(
    `| Possible duplicates: shared phone, different name | ${t.sharedPhoneFlags} |`,
  );
  lines.push(`| Invalid phones | ${t.invalidPhones} |`);
  lines.push(`| Mismatched totals | ${t.mismatches} |`);
  lines.push(`| Unparsed headers | ${t.unparsedHeaders} |`);
  lines.push('');
  lines.push('## Payment status (as recorded in the sheets — not verified)');
  lines.push('');
  lines.push('| Status | Rows | Amount |');
  lines.push('| --- | --- | --- |');
  for (const k of ['PAID', 'PENDING', 'UNKNOWN'] as const) {
    lines.push(`| ${k} | ${t.paymentCounts[k]} | ${inr(t.paymentSums[k])} |`);
  }
  if (s.mode === 'commit') {
    lines.push('');
    lines.push('## Inserted');
    lines.push('');
    lines.push(`- Historical orders: ${t.inserted.orders}`);
    lines.push(`- Historical order lines: ${t.inserted.lines}`);
    lines.push(`- Customers created: ${t.inserted.customers}`);
  }
  lines.push('');
  lines.push('## Files');
  lines.push('');
  lines.push(
    '| File | Market | Date | Status | Rows | Anonymous | Create | Match | Mismatch | PAID | PENDING | UNKNOWN | Inserted |',
  );
  lines.push(
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const f of s.files) {
    const status =
      f.status === 'skipped'
        ? (f.skipReason ?? 'skipped')
        : `${f.status}${f.error ? `: ${f.error}` : ''}`;
    lines.push(
      `| ${f.file} | ${f.marketName ?? ''} | ${f.marketDate ?? ''} | ${status} | ${f.dataRows} | ${f.anonymousRows} | ${f.customersToCreate} | ${f.customersMatched} | ${f.mismatches.length} | ${f.paymentCounts.PAID} | ${f.paymentCounts.PENDING} | ${f.paymentCounts.UNKNOWN} | ${f.inserted.orders} |`,
    );
  }
  lines.push('');
  lines.push('## Needs review');
  lines.push('');
  refList(
    lines,
    'Invalid phones',
    s.files.flatMap((f) => f.invalidPhoneRefs),
  );
  lines.push(
    `### Same name with different phones (${s.possibleDuplicates.length} groups)`,
  );
  lines.push('');
  if (!s.possibleDuplicates.length) lines.push('None.');
  s.possibleDuplicates.forEach((d, i) =>
    lines.push(
      `- Group ${i + 1} (${d.distinctPhones} phones): ${d.refs.join(', ')}`,
    ),
  );
  lines.push('');
  refList(
    lines,
    'Shared phone, different name (new customer flagged)',
    s.files.flatMap((f) => f.sharedPhoneRefs),
  );
  refList(
    lines,
    'PENDING rows',
    s.files.flatMap((f) => f.pendingRefs),
  );
  refList(
    lines,
    'UNKNOWN rows',
    s.files.flatMap((f) => f.unknownRefs),
  );
  lines.push(
    `### Total mismatches (${t.mismatches}) — flagged, never corrected`,
  );
  lines.push('');
  const mm = s.files.flatMap((f) => f.mismatches);
  if (!mm.length) lines.push('None.');
  for (const m of mm) {
    lines.push(
      `- ${m.sourceRef}: sheet Total ${inr(m.total)} vs sum(qty×price) ${inr(m.lineSum)}`,
    );
  }
  lines.push('');
  lines.push('## Unparsed headers');
  lines.push('');
  const uh = s.files.flatMap((f) =>
    f.unparsedHeaders.map((h) => `${f.file}: ${h}`),
  );
  if (!uh.length) lines.push('None.');
  for (const h of uh) lines.push(`- ${h}`);
  lines.push('');
  return lines.join('\n');
}
