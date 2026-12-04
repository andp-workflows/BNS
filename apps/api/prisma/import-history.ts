/**
 * Historical sheet import (CLI only, no HTTP endpoint).
 *
 *   pnpm --filter api import:history -- --dir <folder> --mode preview|commit [--report <folder>]
 *
 * preview writes NOTHING to the database. commit runs one transaction per file
 * and is idempotent (sourceSha256 per file, sourceRef per row).
 * Reports default to C:\BhiniData\reports — never inside the repo.
 */
import path from 'path';

import { PrismaClient } from '@prisma/client';

import { assertNotLiveDb } from '../src/common/db-guard';
import { runHistoryImport } from '../src/customers/history-import/importer';
import { runReceiptBookImport } from '../src/customers/history-import/receipt-book';
import { runPreorderImport } from '../src/farmer-market/preorder-import';

function parseArgs(argv: string[]) {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') continue;
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const value = argv[i + 1];
      if (value && !value.startsWith('--')) {
        args[key] = value;
        i++;
      } else {
        args[key] = 'true';
      }
    }
  }
  return args;
}

async function main() {
  assertNotLiveDb('import-history');
  const args = parseArgs(process.argv.slice(2));
  const dir = args.dir;
  const mode = args.mode;
  const report = args.report ?? 'C:\\BhiniData\\reports';

  if (!dir || (mode !== 'preview' && mode !== 'commit')) {
    console.error(
      'Usage: import:history -- --dir <folder> --mode preview|commit [--source receipt-book|preorders --market-day <id>] [--report <folder>]',
    );
    process.exitCode = 2;
    return;
  }

  const repoRoot = path.resolve(__dirname, '..', '..', '..');
  const reportAbs = path.resolve(report);
  if (reportAbs.toLowerCase().startsWith(repoRoot.toLowerCase())) {
    console.error('Refusing to write an import report inside the repository.');
    process.exitCode = 2;
    return;
  }

  const prisma = new PrismaClient();

  if (args.source === 'preorders') {
    // F9: --source preorders --market-day <id> (day must be DRAFT)
    if (!args['market-day']) {
      console.error('Usage: --source preorders --market-day <marketDayId>');
      process.exitCode = 2;
      await prisma.$disconnect();
      return;
    }
    try {
      const s = await runPreorderImport({
        prisma,
        dir: path.resolve(dir),
        marketDayId: args['market-day'],
        mode,
        reportDir: reportAbs,
      });
      console.log(
        `preorders ${mode}: files=${s.files} rows=${s.rowsRead} withItems=${s.rowsWithItems} ` +
          `withoutItems=${s.rowsWithoutItems} ordersNew=${s.ordersNew} alreadyImported=${s.ordersAlreadyImported} ` +
          `itemsNew=${s.itemsNew} matchedColumns=${s.matchedColumns} unmatchedColumns=${s.unmatchedColumns.length}`,
      );
      console.log(`Report: ${s.reportPath}`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    } finally {
      await prisma.$disconnect();
    }
    return;
  }

  if (args.source === 'receipt-book') {
    try {
      const s = await runReceiptBookImport({
        prisma,
        dir: path.resolve(dir),
        mode,
        reportDir: reportAbs,
      });
      console.log(
        `receipt-book ${mode}: detected=${s.receiptsDetected} kept=${s.receiptsKept} dupesAcrossTabs=${s.duplicatesAcrossTabs} ` +
          `gifts=${s.giftNotes} highlighted=${s.highlighted} customersCreated=${s.customersCreated} ` +
          `customersLinked=${s.customersLinked} ambiguous=${s.ambiguousNames} inserted=${s.inserted} ` +
          `flags=${JSON.stringify(s.flags)}`,
      );
      for (const f of s.files) {
        console.log(
          `${f.file}: ${f.status}${f.error ? ` ${f.error}` : ''} (inserted ${f.inserted})`,
        );
      }
      console.log(`Report: ${s.reportPath}`);
    } finally {
      await prisma.$disconnect();
    }
    return;
  }

  try {
    const summary = await runHistoryImport({
      prisma,
      dir: path.resolve(dir),
      mode,
      reportDir: reportAbs,
    });
    const t = summary.totals;
    console.log(
      `${mode}: files=${t.files} alreadyImported=${t.filesAlreadyImported} skipped=${t.filesSkipped} errors=${t.filesWithErrors} ` +
        `rows=${t.dataRows} anonymous=${t.anonymousRows} create=${t.customersToCreate} match=${t.customersMatched} ` +
        `possibleDuplicates=${t.possibleDuplicates} sharedPhone=${t.sharedPhoneFlags} mismatches=${t.mismatches} ` +
        `PAID=${t.paymentCounts.PAID} PENDING=${t.paymentCounts.PENDING} UNKNOWN=${t.paymentCounts.UNKNOWN} ` +
        `insertedOrders=${t.inserted.orders}`,
    );
    for (const f of summary.files) {
      if (f.status === 'already imported') {
        console.log(`${f.file}: already imported (0 new rows)`);
      }
      if (f.status === 'skipped') console.log(`${f.file}: ${f.skipReason}`);
      if (f.status === 'error') console.log(`${f.file}: ERROR ${f.error}`);
    }
    console.log(`Report: ${summary.reportPath}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
