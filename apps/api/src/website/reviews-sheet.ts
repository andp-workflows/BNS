import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';

import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  buildTemplate,
  CellError,
  readUpload,
  SheetSpec,
} from '../excel/sheet';
import { FEATURED_MAX, MARKET_WORDS, SECTION_LABEL } from './content';
import { REVIEW_SOURCES } from './website.dto';
import { Upload, WebsiteService } from './website.service';

/**
 * TASK-23: customer reviews from Excel (TASK-21 helper): template → upload → dry run → confirm.
 * A row that matches an existing review (same name, date and text) is "no change", so the same file
 * twice adds nothing. Products are matched by SKU. Export: every review as .xlsx.
 */
export const REVIEW_SHEET = (skus: string[]): SheetSpec => ({
  sheet: 'Reviews',
  title: 'Bhini Naturals: customer reviews for the website',
  intro: [
    'Only add reviews the customer agreed to share. Show a first name or initials, never a full name or phone number.',
    'Source is for your records only; the website never shows it.',
  ],
  columns: [
    {
      key: 'name',
      header: 'Name',
      required: true,
      maxLength: 60,
      help: 'As shown on the website: a first name or initials.',
      example: 'Asha K.',
      width: 18,
    },
    {
      key: 'stars',
      header: 'Stars',
      type: 'int',
      required: true,
      min: 1,
      help: '1 to 5.',
      example: 5,
      width: 10,
    },
    {
      key: 'text',
      header: 'Review',
      required: true,
      maxLength: 600,
      help: "The customer's words, up to 600 characters.",
      example: 'Lovely soap, gentle on skin.',
      width: 60,
    },
    {
      key: 'date',
      header: 'Date',
      type: 'date',
      required: true,
      help: 'When the customer wrote it.',
      example: '2026-11-20',
      width: 14,
    },
    {
      key: 'sku',
      header: 'Product SKU',
      suggest: skus,
      help: 'Optional: the product the review is about (SKU from Product Master).',
      example: 'SOAP-NEEM',
      width: 22,
    },
    {
      key: 'source',
      header: 'Source',
      type: 'enum',
      options: [...REVIEW_SOURCES],
      help: 'Where it came from (not shown on the website). Empty = Direct.',
      example: 'Direct',
      width: 14,
    },
    {
      key: 'visible',
      header: 'Visible',
      type: 'yesno',
      help: 'Show on the website. Empty = Yes.',
      example: 'Yes',
      width: 10,
    },
    {
      key: 'featured',
      header: 'Featured on Home',
      type: 'yesno',
      help: `At most ${FEATURED_MAX} reviews on Home. Empty = No.`,
      example: 'No',
      width: 18,
    },
  ],
});

export interface ReviewImportResult {
  dryRun: boolean;
  fatal: string | null;
  summary: {
    rows: number;
    new: number;
    unchanged: number;
    errors: number;
    imported: number;
  };
  lines: {
    row: number;
    status: 'NEW' | 'SAME' | 'ERROR';
    label: string;
    messages: string[];
  }[];
  errors: CellError[];
  warning: string | null;
}

@Injectable()
export class ReviewsSheetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly website: WebsiteService,
  ) {}

  private async skus() {
    const p = await this.prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, sku: true },
      orderBy: { sku: 'asc' },
    });
    return p;
  }

  async template() {
    return buildTemplate(REVIEW_SHEET((await this.skus()).map((p) => p.sku)));
  }

  async run(
    file: Upload,
    confirm: boolean,
    actorId: string,
  ): Promise<ReviewImportResult> {
    const products = await this.skus();
    const bySku = new Map(products.map((p) => [p.sku.toLowerCase(), p.id]));
    const spec = REVIEW_SHEET(products.map((p) => p.sku));
    const read = await readUpload(file.buffer, file.originalname, spec);
    const out: ReviewImportResult = {
      dryRun: !confirm,
      fatal: read.fatal ?? null,
      summary: {
        rows: read.rows.length,
        new: 0,
        unchanged: 0,
        errors: 0,
        imported: 0,
      },
      lines: [],
      errors: [...read.errors],
      warning: null,
    };
    if (read.fatal) return out;
    const existing = await this.prisma.review.findMany({
      select: { name: true, text: true, reviewedOn: true },
    });
    const key = (n: string, d: string, t: string) =>
      `${n.trim().toLowerCase()}|${d}|${t.trim().replace(/\s+/g, ' ').toLowerCase()}`;
    const seen = new Set(
      existing.map((r) =>
        key(r.name, r.reviewedOn.toISOString().slice(0, 10), r.text),
      ),
    );
    let featured = await this.prisma.review.count({
      where: { featured: true },
    });
    const market: string[] = [];
    const toCreate: Parameters<PrismaService['review']['create']>[0]['data'][] =
      [];
    for (const r of read.rows) {
      const v = r.values;
      const messages = read.errors
        .filter((e) => e.row === r.row)
        .map((e) => `${e.column}: ${e.message}`);
      const stars = v.stars as number | null;
      if (stars !== null && (stars < 1 || stars > 5)) {
        messages.push('Stars: must be 1 to 5');
        out.errors.push({
          row: r.row,
          column: 'Stars',
          message: 'must be 1 to 5',
        });
      }
      let productId: string | null = null;
      if (v.sku) {
        productId = bySku.get(String(v.sku).toLowerCase()) ?? null;
        if (!productId) {
          messages.push('Product SKU: not in Product Master');
          out.errors.push({
            row: r.row,
            column: 'Product SKU',
            message: 'is not in Product Master',
          });
        }
      }
      const isFeatured = v.featured === true;
      const label = `${String(v.name ?? '')}${stars ? `, ${stars} stars` : ''}`;
      if (messages.length) {
        out.summary.errors++;
        out.lines.push({ row: r.row, status: 'ERROR', label, messages });
        continue;
      }
      const k = key(String(v.name), String(v.date), String(v.text));
      if (seen.has(k)) {
        out.summary.unchanged++;
        out.lines.push({
          row: r.row,
          status: 'SAME',
          label,
          messages: ['Already there'],
        });
        continue;
      }
      if (isFeatured && featured >= FEATURED_MAX) {
        const m = `Featured on Home: at most ${FEATURED_MAX}; set it to No`;
        out.summary.errors++;
        out.errors.push({
          row: r.row,
          column: 'Featured on Home',
          message: `at most ${FEATURED_MAX} reviews can be featured`,
        });
        out.lines.push({ row: r.row, status: 'ERROR', label, messages: [m] });
        continue;
      }
      if (isFeatured) featured++;
      seen.add(k);
      if (MARKET_WORDS.test(`${String(v.name)} ${String(v.text)}`))
        market.push(`row ${r.row}`);
      out.summary.new++;
      out.lines.push({ row: r.row, status: 'NEW', label, messages: [] });
      toCreate.push({
        name: String(v.name).trim(),
        stars: stars!,
        text: String(v.text).trim(),
        reviewedOn: new Date(`${String(v.date)}T00:00:00Z`),
        productId,
        source: (v.source as string | null) ?? 'Direct',
        visible: v.visible === null ? true : v.visible === true,
        featured: isFeatured,
      });
    }
    if (market.length)
      out.warning = `The website does not mention the farmers market (D86). Please reword the review text on ${market.join(', ')}.`;
    if (confirm && toCreate.length) {
      await this.prisma.$transaction(async (tx) => {
        await tx.review.createMany({ data: toCreate });
        await AuditService.record(
          tx,
          actorId,
          'website.update',
          'Website',
          'reviews',
          null,
          {
            area: SECTION_LABEL.reviews,
            imported: `${toCreate.length} review${toCreate.length === 1 ? '' : 's'} from ${file.originalname}`,
          },
        );
      });
      out.summary.imported = toCreate.length;
      this.website.dropPublicCache();
    }
    return out;
  }

  /** Every review as .xlsx (the same columns as the template, plus the product name). */
  async export() {
    const rows = await this.website.reviews();
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bhini Naturals OPS';
    const ws = wb.addWorksheet('Reviews', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    ws.columns = [
      { header: 'Name', key: 'name', width: 18 },
      { header: 'Stars', key: 'stars', width: 8 },
      { header: 'Review', key: 'text', width: 60 },
      { header: 'Date', key: 'date', width: 12 },
      { header: 'Product SKU', key: 'sku', width: 20 },
      { header: 'Product', key: 'product', width: 28 },
      { header: 'Source', key: 'source', width: 12 },
      { header: 'Visible', key: 'visible', width: 9 },
      { header: 'Featured on Home', key: 'featured', width: 16 },
    ];
    ws.getRow(1).font = { bold: true };
    for (const r of rows) {
      const row = ws.addRow({
        name: r.name,
        stars: r.stars,
        text: r.text,
        date: new Date(`${r.reviewedOn}T00:00:00Z`),
        sku: r.sku ?? '',
        product: r.product ?? '',
        source: r.source,
        visible: r.visible ? 'Yes' : 'No',
        featured: r.featured ? 'Yes' : 'No',
      });
      row.getCell('date').numFmt = 'dd-mm-yyyy';
      row.getCell('text').alignment = { wrapText: true, vertical: 'top' };
    }
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
}
