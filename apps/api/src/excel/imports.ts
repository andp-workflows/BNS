import { BadRequestException, HttpException, Injectable } from '@nestjs/common';
import { PackUnit, ProductApproval, RawMaterialUnit } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { normalizePhone } from '../customers/phone';
import { CustomersService } from '../customers/services/customers.service';
import { sharedStock } from '../common/shared-stock';
import { MarketFlowService } from '../farmer-market/services/market-flow.service';
import {
  importOpeningStock,
  OPENING_STOCK_HEADERS,
} from '../inventory/opening-stock';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateProductDto,
  SKU_PATTERN,
} from '../products/dto/create-product.dto';
import { normalizeProductKey } from '../products/product-key';
import {
  applyProductRules,
  ProductsService,
} from '../products/services/products.service';
import { MaterialsService, todayIst } from '../raw-materials/materials.service';
import { convertUnit, materialKey, UNIT_LABEL } from '../raw-materials/units';
import {
  buildTemplate,
  CellError,
  CellOut,
  readUpload,
  SheetSpec,
  UploadRow,
} from './sheet';

/**
 * TASK-21 WP-D: the Excel imports. Each one: template → upload → dry run (counts and
 * every problem by row and column) → confirm. Confirm validates again and only writes rows
 * without problems; re-running the same file imports nothing new. The rules are the ones the
 * screens use: opening stock reuses the TASK-13 import, products the Product Master rules,
 * customers the phone matching and duplicate rules, pre-orders the market-day rules,
 * raw materials (TASK-26) the Receive rules.
 */

export const IMPORT_KINDS = [
  'opening-stock',
  'products',
  'customers',
  'pre-orders',
  'raw-materials',
] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];
/** Owner-only imports (the data is Owner-only today). */
export const OWNER_ONLY: ImportKind[] = ['opening-stock', 'products'];

export type LineStatus = 'NEW' | 'UPDATE' | 'SAME' | 'ERROR';
export interface ImportLine {
  row: number;
  status: LineStatus;
  label: string;
  messages: string[];
}
export interface ImportResult {
  kind: ImportKind;
  dryRun: boolean;
  fileName: string;
  fatal: string | null;
  /** What the file has that is not imported, in plain words. */
  notes: string[];
  summary: {
    rows: number;
    new: number;
    updated: number;
    unchanged: number;
    errors: number;
    imported: number;
  };
  lines: ImportLine[];
  errors: CellError[];
}

const str = (v: CellOut) => (v === null ? '' : String(v));

/** TASK-27: a column with no place in OPS is said, never dropped in silence. */
function ignoredNotes(columns: string[]): string[] {
  const prices = columns.filter((c) => /price|rate/i.test(c));
  const other = columns.filter((c) => !prices.includes(c));
  return [
    ...(prices.length
      ? [
          `Not imported: ${prices.join(', ')}. OPS has one price per product for now. Prices per market come after the price types are decided; keep them in your file.`,
        ]
      : []),
    ...(other.length
      ? [
          `Not imported: ${other.join(', ')}. OPS has no place for ${other.length > 1 ? 'these' : 'this'} yet; keep ${other.length > 1 ? 'them' : 'it'} in your file.`,
        ]
      : []),
  ];
}

function result(
  kind: ImportKind,
  fileName: string,
  dryRun: boolean,
  lines: ImportLine[],
  errors: CellError[],
  imported = 0,
  fatal: string | null = null,
  notes: string[] = [],
): ImportResult {
  const count = (s: LineStatus) => lines.filter((l) => l.status === s).length;
  return {
    kind,
    dryRun,
    fileName,
    fatal,
    notes,
    summary: {
      rows: lines.length,
      new: count('NEW'),
      updated: count('UPDATE'),
      unchanged: count('SAME'),
      errors: count('ERROR'),
      imported,
    },
    lines,
    errors,
  };
}

/** Row-level problems: cell problems first, then the rule problems of that row. */
function withCellErrors(
  rows: UploadRow[],
  errors: CellError[],
): { ok: UploadRow[]; bad: ImportLine[] } {
  const badRows = new Set(errors.map((e) => e.row));
  return {
    ok: rows.filter((r) => !badRows.has(r.row)),
    bad: rows
      .filter((r) => badRows.has(r.row))
      .map((r) => ({
        row: r.row,
        status: 'ERROR' as const,
        label: str(Object.values(r.values)[0]),
        messages: errors
          .filter((e) => e.row === r.row)
          .map((e) => `${e.column}: ${e.message}`),
      })),
  };
}

const message = (e: unknown) => {
  if (e instanceof HttpException) {
    const r = e.getResponse() as string | { message?: string | string[] };
    const m = typeof r === 'string' ? r : r.message;
    return Array.isArray(m) ? m.join('; ') : (m ?? e.message);
  }
  return (e as Error).message;
};

@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
    private readonly customers: CustomersService,
    private readonly market: MarketFlowService,
    private readonly materials: MaterialsService,
  ) {}

  // ------------------------------------------------------------- specs

  async spec(kind: ImportKind): Promise<SheetSpec> {
    if (kind === 'opening-stock' || kind === 'pre-orders') {
      const skus = (
        await this.prisma.product.findMany({
          where: { isActive: true },
          select: { sku: true },
          orderBy: { sku: 'asc' },
        })
      ).map((p) => p.sku);
      if (kind === 'opening-stock')
        return {
          sheet: 'Opening stock',
          title:
            'Opening stock: one row per batch on the shelf (from the physical count).',
          intro: [
            'A batch number that is already in OPS is skipped, so uploading the same file again adds nothing.',
          ],
          columns: [
            {
              key: 'sku',
              header: 'SKU',
              required: true,
              suggest: skus,
              help: 'The product code from Product Master (pick from the list).',
              example: 'TEST-SKU-25G',
              width: 24,
            },
            {
              key: 'batch_number',
              header: 'Batch number',
              required: true,
              maxLength: 60,
              help: 'The code on the batch label. Each batch once.',
              example: 'LOT-2026-001',
              width: 18,
            },
            {
              key: 'expiry_date',
              header: 'Expiry date',
              type: 'date',
              required: true,
              help: 'Best before on the label.',
              example: '2027-06-30',
              width: 14,
            },
            {
              key: 'quantity',
              header: 'Quantity',
              type: 'int',
              min: 0,
              above: true,
              required: true,
              help: 'Units counted on the shelf.',
              example: 24,
            },
            {
              key: 'note',
              header: 'Note',
              maxLength: 200,
              help: 'Where it was counted, by whom.',
              example: 'counted on shelf A',
              width: 28,
            },
          ],
        };
      return {
        sheet: 'Pre-orders',
        title:
          'Pre-orders for one market day: one row per product a customer ordered.',
        intro: [
          'Rows with the same customer name and phone become one pre-order.',
          'The market day must still be in planning. A customer who already has a pre-order on that day is skipped, so uploading the same file again adds nothing.',
        ],
        columns: [
          {
            key: 'customer_name',
            header: 'Customer name',
            required: true,
            maxLength: 100,
            help: 'As the customer gave it.',
            example: 'Synthetic Asha',
            width: 24,
          },
          {
            key: 'phone',
            header: 'Phone',
            maxLength: 20,
            help: '10-digit mobile; links the pre-order to the customer.',
            example: '9000000000',
            width: 16,
          },
          {
            key: 'sku',
            header: 'SKU',
            required: true,
            suggest: skus,
            help: 'The product code (pick from the list).',
            example: 'TEST-SKU-25G',
            width: 24,
          },
          {
            key: 'quantity',
            header: 'Quantity',
            type: 'int',
            min: 0,
            above: true,
            required: true,
            help: 'Units ordered.',
            example: 2,
          },
        ],
      };
    }
    if (kind === 'raw-materials') {
      const names = (await this.materials.list()).map((m) => m.name);
      return {
        sheet: 'Raw materials',
        title: 'Raw materials that arrived: one row per arrival.',
        intro: [
          'A material that is not on the list yet is added, in the unit of its first row.',
          'An arrival that is already recorded (same material, date, quantity, unit and supplier) is skipped, so uploading the same file again adds nothing.',
        ],
        columns: [
          {
            key: 'material',
            header: 'Material',
            required: true,
            maxLength: 120,
            suggest: names,
            help: 'Pick from the list, or type a new name.',
            example: 'Test coconut oil',
            width: 28,
          },
          {
            key: 'quantity',
            header: 'Quantity',
            type: 'number',
            min: 0,
            above: true,
            required: true,
            help: 'How much arrived.',
            example: 25,
          },
          {
            key: 'unit',
            header: 'Unit',
            type: 'enum',
            options: Object.values(UNIT_LABEL),
            required: true,
            help: 'The unit of the quantity.',
            example: 'kg',
            width: 10,
          },
          {
            key: 'received_on',
            header: 'Date received',
            type: 'date',
            required: true,
            help: 'The day it arrived. Not in the future.',
            example: '2026-12-01',
            width: 16,
          },
          {
            key: 'supplier',
            header: 'Supplier',
            maxLength: 150,
            help: 'Who it came from.',
            example: 'Synthetic Supplier',
            width: 24,
          },
          {
            key: 'note',
            header: 'Note',
            maxLength: 500,
            help: 'For example the bill number or the drum.',
            example: 'second drum',
            width: 28,
          },
        ],
      };
    }
    if (kind === 'products') {
      const categories = (
        await this.prisma.product.findMany({
          where: { category: { not: null } },
          distinct: ['category'],
          select: { category: true },
          orderBy: { category: 'asc' },
        })
      ).map((p) => p.category!);
      return {
        sheet: 'Products',
        title:
          'Product Master: one row per product size. A SKU already in OPS is updated; a new SKU is added.',
        intro: [
          'Empty optional cells keep what OPS has for an existing product.',
          'A product can be on the website only when it is active and APPROVED.',
          'One price per product (the selling price), as on the Product Master screen.',
        ],
        columns: [
          {
            key: 'sku',
            header: 'SKU',
            aliases: ['SKU / short name'],
            required: true,
            maxLength: 40,
            help: '2–40 characters: capital letters, digits and "-".',
            example: 'TEST-OIL-HAIR-100ML',
            width: 24,
          },
          {
            key: 'productName',
            header: 'Product name',
            required: true,
            maxLength: 150,
            help: 'Name without the size.',
            example: 'Test Hair Oil',
            width: 26,
          },
          {
            key: 'variantOrSize',
            header: 'Variant / size',
            aliases: ['Size name'],
            required: true,
            maxLength: 50,
            help: 'For example 100 ml, 25 g, Pack of 2.',
            example: '100 ml',
            width: 16,
          },
          {
            key: 'sellingPrice',
            header: 'Selling price',
            aliases: ['Regular price'],
            type: 'number',
            min: 0,
            required: true,
            help: 'Rupees. 0 means not for sale on the website.',
            example: 250,
          },
          {
            key: 'category',
            header: 'Category',
            maxLength: 100,
            suggest: categories,
            help: 'Pick from the list or type a new one.',
            example: 'Hair Care',
            width: 20,
          },
          {
            key: 'description',
            header: 'Description',
            maxLength: 1000,
            help: 'Short text for the website.',
            example: 'Test description',
            width: 40,
          },
          {
            key: 'packWeightValue',
            header: 'Pack weight',
            type: 'number',
            min: 0,
            above: true,
            help: 'Number only; give the unit too.',
            example: 100,
          },
          {
            key: 'packWeightUnit',
            header: 'Pack unit',
            aliases: ['Pack weight unit'],
            type: 'enum',
            options: Object.values(PackUnit),
            help: 'G, ML or PCS; give the weight too.',
            example: 'ML',
          },
          {
            key: 'approvalStatus',
            header: 'Approval',
            type: 'enum',
            options: Object.values(ProductApproval),
            help: 'PROVISIONAL until Amrita approves the product.',
            example: 'PROVISIONAL',
            width: 16,
          },
          {
            key: 'isActive',
            header: 'Active',
            type: 'yesno',
            help: 'No hides it everywhere.',
            example: 'Yes',
          },
          {
            key: 'isWebsiteAvailable',
            header: 'On website',
            type: 'yesno',
            help: 'Yes only for active, APPROVED products.',
            example: 'No',
          },
        ],
      };
    }
    return {
      sheet: 'Customers',
      title:
        'Customers: one row per person. A known phone number updates that customer; a new one is added.',
      intro: [
        'Matching is by phone, as on the Customers screen. Without a phone, a customer with exactly the same name and no phone is treated as the same person.',
        'Empty optional cells keep what OPS has.',
      ],
      columns: [
        {
          key: 'customerName',
          header: 'Name',
          required: true,
          maxLength: 100,
          help: 'Full name.',
          example: 'Synthetic Rahul',
          width: 24,
        },
        {
          key: 'phone',
          header: 'Phone',
          maxLength: 20,
          help: '10-digit mobile.',
          example: '9000000000',
          width: 16,
        },
        {
          key: 'email',
          header: 'Email',
          maxLength: 120,
          help: 'Optional.',
          example: 'rahul@example.com',
          width: 24,
        },
        {
          key: 'address',
          header: 'Address',
          maxLength: 255,
          help: 'Optional.',
          example: '12 Test Lane, Pune',
          width: 32,
        },
        {
          key: 'notes',
          header: 'Notes',
          maxLength: 500,
          help: 'Optional.',
          example: 'test row',
          width: 28,
        },
      ],
    };
  }

  async template(kind: ImportKind) {
    return buildTemplate(await this.spec(kind));
  }

  // ------------------------------------------------------------- run

  async run(
    kind: ImportKind,
    file: { buffer: Buffer; originalname: string },
    opts: { confirm: boolean; actorId: string; marketDayId?: string },
  ): Promise<ImportResult> {
    const fileName = file.originalname.slice(0, 200);
    const up = await readUpload(file.buffer, fileName, await this.spec(kind));
    if (up.fatal)
      return result(kind, fileName, !opts.confirm, [], [], 0, up.fatal);
    const { ok, bad } = withCellErrors(up.rows, up.errors);
    const go = {
      'opening-stock': () => this.openingStock(ok, fileName, opts),
      products: () => this.productRows(ok, opts),
      customers: () => this.customerRows(ok, opts),
      'pre-orders': () => this.preOrderRows(ok, opts),
      'raw-materials': () => this.rawMaterialRows(ok, opts),
    }[kind];
    const out = await go();
    if (typeof out === 'string')
      return result(kind, fileName, !opts.confirm, [], up.errors, 0, out);
    const lines = [...bad, ...out.lines].sort((a, b) => a.row - b.row);
    return result(
      kind,
      fileName,
      !opts.confirm,
      lines,
      up.errors,
      out.imported,
      null,
      ignoredNotes(up.ignored ?? []),
    );
  }

  private async openingStock(
    rows: UploadRow[],
    fileName: string,
    opts: { confirm: boolean; actorId: string },
  ) {
    // The TASK-13 import does the checks and the writes; this only feeds it the rows.
    const esc = (v: CellOut) => `"${str(v).replace(/"/g, '""')}"`;
    const csv = [
      OPENING_STOCK_HEADERS.join(','),
      ...rows.map((r) =>
        OPENING_STOCK_HEADERS.map((h) => esc(r.values[h])).join(','),
      ),
    ].join('\n');
    const res = await importOpeningStock(this.prisma, {
      csv,
      fileName,
      confirm: opts.confirm,
      actorId: opts.actorId,
    });
    const lines = res.rows.map((x, i): ImportLine => {
      const already = x.messages.some((m) =>
        m.startsWith('Batch already exists'),
      );
      return {
        row: rows[i].row,
        status: already ? 'SAME' : x.status === 'ERROR' ? 'ERROR' : 'NEW',
        label: `${x.sku} ${x.batchNumber}`,
        messages: already ? ['Already imported'] : x.messages,
      };
    });
    return { lines, imported: res.dryRun ? 0 : res.summary.imported };
  }

  private async productRows(
    rows: UploadRow[],
    opts: { confirm: boolean; actorId: string },
  ) {
    const existing = await this.prisma.product.findMany({
      where: { sku: { in: rows.map((r) => str(r.values.sku)) } },
    });
    const bySku = new Map(existing.map((p) => [p.sku, p]));
    const keys = new Map(
      (
        await this.prisma.product.findMany({
          select: { sku: true, normalizedKey: true },
        })
      ).map((p) => [p.normalizedKey, p.sku]),
    );
    const seen = new Set<string>();
    const plan: { line: ImportLine; apply?: () => Promise<unknown> }[] = [];
    for (const r of rows) {
      const v = r.values;
      const sku = str(v.sku).toUpperCase();
      const line: ImportLine = {
        row: r.row,
        status: 'NEW',
        label: `${sku} ${str(v.productName)} ${str(v.variantOrSize)}`.trim(),
        messages: [],
      };
      plan.push({ line });
      const fail = (m: string) => {
        line.status = 'ERROR';
        line.messages.push(m);
      };
      if (!SKU_PATTERN.test(sku))
        fail('SKU: 2–40 characters: A-Z, 0-9 and "-"');
      if (seen.has(sku)) fail('SKU: repeated in this file');
      seen.add(sku);
      const old = bySku.get(sku);
      const given = <T>(k: string, f: (x: CellOut) => T) =>
        v[k] === null ? undefined : f(v[k]);
      const dto = {
        sku,
        productName: str(v.productName),
        variantOrSize: str(v.variantOrSize),
        sellingPrice: Number(v.sellingPrice),
        category: given('category', str),
        description: given('description', str),
        packWeightValue: given('packWeightValue', Number),
        packWeightUnit: given('packWeightUnit', (x) => str(x) as PackUnit),
        approvalStatus: given(
          'approvalStatus',
          (x) => str(x) as ProductApproval,
        ),
        isActive: given('isActive', Boolean),
        isWebsiteAvailable: given('isWebsiteAvailable', Boolean),
      };
      for (const e of await validate(plainToInstance(CreateProductDto, dto)))
        fail(Object.values(e.constraints ?? {}).join('; '));
      const key = normalizeProductKey(dto.productName, dto.variantOrSize);
      const owner = keys.get(key);
      if (owner && owner !== sku)
        fail(`A product with this name and size already exists (SKU ${owner})`);
      try {
        applyProductRules(
          {
            isActive: dto.isActive ?? old?.isActive ?? true,
            isWebsiteAvailable:
              dto.isWebsiteAvailable ?? old?.isWebsiteAvailable ?? false,
            approvalStatus:
              dto.approvalStatus ??
              old?.approvalStatus ??
              ProductApproval.PROVISIONAL,
            packWeightValue:
              dto.packWeightValue ??
              (old?.packWeightValue == null
                ? null
                : Number(old.packWeightValue)),
            packWeightUnit: dto.packWeightUnit ?? old?.packWeightUnit ?? null,
          },
          dto,
        );
      } catch (e) {
        fail(message(e));
      }
      if (line.status === 'ERROR') continue;
      if (!old) {
        plan[plan.length - 1].apply = () =>
          this.products.createProduct(dto, opts.actorId);
        continue;
      }
      const change = Object.fromEntries(
        Object.entries(dto).filter(([k, x]) => {
          if (x === undefined || k === 'sku') return false;
          const cur = (old as Record<string, unknown>)[k];
          return typeof x === 'number' ? Number(cur) !== x : cur !== x;
        }),
      );
      if (!Object.keys(change).length) {
        line.status = 'SAME';
        continue;
      }
      line.status = 'UPDATE';
      line.messages.push(`Changes: ${Object.keys(change).join(', ')}`);
      plan[plan.length - 1].apply = () =>
        this.products.updateProduct(old.id, change, opts.actorId);
    }
    return this.applyPlan(plan, opts.confirm);
  }

  private async customerRows(
    rows: UploadRow[],
    opts: { confirm: boolean; actorId: string },
  ) {
    const plan: { line: ImportLine; apply?: () => Promise<unknown> }[] = [];
    const seen = new Set<string>();
    for (const r of rows) {
      const v = r.values;
      const name = str(v.customerName);
      const rawPhone = str(v.phone);
      const phone = rawPhone ? normalizePhone(rawPhone) : null;
      const line: ImportLine = {
        row: r.row,
        status: 'NEW',
        label: `${name}${phone ? ` ${phone}` : ''}`,
        messages: [],
      };
      plan.push({ line });
      if (rawPhone && !phone) {
        line.status = 'ERROR';
        line.messages.push(
          'Phone: must be a 10-digit mobile number starting 6–9',
        );
        continue;
      }
      const email = str(v.email);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        line.status = 'ERROR';
        line.messages.push('Email: is not an email address');
        continue;
      }
      const key = phone ?? `name:${name.toLowerCase()}`;
      if (seen.has(key)) {
        line.status = 'ERROR';
        line.messages.push(
          phone
            ? 'Phone: repeated in this file'
            : 'Name: repeated in this file (add a phone)',
        );
        continue;
      }
      seen.add(key);
      const matches = phone
        ? await this.prisma.customer.findMany({
            where: { phoneNormalized: phone, mergedIntoId: null },
          })
        : await this.prisma.customer.findMany({
            where: {
              customerName: { equals: name, mode: 'insensitive' },
              phoneNormalized: null,
              mergedIntoId: null,
            },
          });
      if (matches.length > 1) {
        line.status = 'ERROR';
        line.messages.push(
          `${matches.length} customers match; merge them on the Customers screen first`,
        );
        continue;
      }
      const data = {
        customerName: name,
        email: email || undefined,
        address: str(v.address) || undefined,
        notes: str(v.notes) || undefined,
      };
      const old = matches[0];
      if (!old) {
        plan[plan.length - 1].apply = () =>
          this.customers.createCustomer(
            { ...data, phone: rawPhone || undefined },
            opts.actorId,
          );
        continue;
      }
      const change = Object.fromEntries(
        Object.entries(data).filter(
          ([k, x]) =>
            x !== undefined && (old as Record<string, unknown>)[k] !== x,
        ),
      );
      if (!Object.keys(change).length) {
        line.status = 'SAME';
        continue;
      }
      line.status = 'UPDATE';
      line.messages.push(`Changes: ${Object.keys(change).join(', ')}`);
      plan[plan.length - 1].apply = () =>
        this.customers.updateCustomer(old.id, change, opts.actorId);
    }
    return this.applyPlan(plan, opts.confirm);
  }

  private async preOrderRows(
    rows: UploadRow[],
    opts: { confirm: boolean; actorId: string; marketDayId?: string },
  ) {
    if (!opts.marketDayId) return 'Choose the market day first.';
    const day = await this.prisma.marketDay.findUnique({
      where: { id: opts.marketDayId },
    });
    if (!day) return 'Market day not found.';
    if (day.status !== 'DRAFT')
      return day.status === 'CLOSED'
        ? 'This market day is closed. Choose a day that is still being planned.'
        : 'This market has started, so it takes no new pre-orders. Sell as a walk-in, or tap “Back to planning” on the market day.';
    const products = await this.prisma.product.findMany({
      where: { sku: { in: rows.map((r) => str(r.values.sku)) } },
      select: { id: true, sku: true, isActive: true },
    });
    const bySku = new Map(products.map((p) => [p.sku, p]));
    const already = await this.prisma.farmerMarketOrder.findMany({
      where: {
        marketDayId: day.id,
        orderType: 'PRE_ORDER',
        status: { not: 'CANCELLED' },
      },
      select: { customerName: true, customerPhone: true },
    });
    const who = (name: string, phone: string | null) =>
      `${name.trim().toLowerCase()}|${phone ?? ''}`;
    const done = new Set(
      already.map((o) =>
        who(o.customerName ?? '', normalizePhone(o.customerPhone)),
      ),
    );
    const groups = new Map<
      string,
      {
        name: string;
        phone: string;
        lines: ImportLine[];
        items: { productId: string; quantity: number }[];
      }
    >();
    const all: ImportLine[] = [];
    for (const r of rows) {
      const v = r.values;
      const name = str(v.customer_name);
      const rawPhone = str(v.phone);
      const phone = rawPhone ? normalizePhone(rawPhone) : null;
      const sku = str(v.sku);
      const line: ImportLine = {
        row: r.row,
        status: 'NEW',
        label: `${name} · ${sku} × ${str(v.quantity)}`,
        messages: [],
      };
      all.push(line);
      const product = bySku.get(sku);
      if (rawPhone && !phone)
        line.messages.push(
          'Phone: must be a 10-digit mobile number starting 6–9',
        );
      if (!product)
        line.messages.push(`SKU: "${sku}" is not in Product Master`);
      else if (!product.isActive) line.messages.push(`SKU: ${sku} is inactive`);
      if (line.messages.length) {
        line.status = 'ERROR';
        continue;
      }
      const k = who(name, phone);
      if (done.has(k)) {
        line.status = 'SAME';
        line.messages.push('Already has a pre-order on this day');
        continue;
      }
      const g = groups.get(k) ?? {
        name,
        phone: rawPhone,
        lines: [],
        items: [],
      };
      g.lines.push(line);
      g.items.push({ productId: product!.id, quantity: Number(v.quantity) });
      groups.set(k, g);
    }
    // The first customers in the file get the stock; who asks for more than is left is told now, not after.
    const free = new Map(
      [
        ...(await sharedStock(
          this.prisma,
          products.map((p) => p.id),
        )),
      ].map(([id, s]) => [id, s.free]),
    );
    for (const [k, g] of groups) {
      const need = new Map<string, number>();
      for (const i of g.items)
        need.set(i.productId, (need.get(i.productId) ?? 0) + i.quantity);
      const short = [...need].filter(([id, n]) => n > (free.get(id) ?? 0));
      if (!short.length) {
        for (const [id, n] of need) free.set(id, (free.get(id) ?? 0) - n);
        continue;
      }
      for (const l of g.lines) {
        l.status = 'ERROR';
        l.messages.push(
          `Only ${short.map(([id]) => `${Math.max(0, free.get(id) ?? 0)} of ${products.find((p) => p.id === id)!.sku}`).join(', ')} left. Lower the quantity, or pack more first.`,
        );
      }
      groups.delete(k);
    }
    let imported = 0;
    if (opts.confirm) {
      for (const g of groups.values()) {
        try {
          // All of it or none: a product that is short leaves no half order behind (TASK-27).
          await this.market.createPreOrder(
            day.id,
            {
              customerName: g.name,
              customerPhone: normalizePhone(g.phone) ?? undefined,
              items: g.items,
            },
            opts.actorId,
          );
          imported += g.lines.length;
        } catch (e) {
          for (const l of g.lines) {
            l.status = 'ERROR';
            l.messages.push(message(e));
          }
        }
      }
    }
    return { lines: all, imported };
  }

  private async rawMaterialRows(
    rows: UploadRow[],
    opts: { confirm: boolean; actorId: string },
  ) {
    const unitOf = new Map(
      (await this.materials.list()).map((m) => [materialKey(m.name), m.unit]),
    );
    const units = Object.entries(UNIT_LABEL) as [RawMaterialUnit, string][];
    const same = (x: {
      material: string;
      receivedOn: string;
      quantity: number;
      unit: RawMaterialUnit;
      supplier: string | null;
    }) =>
      [
        materialKey(x.material),
        x.receivedOn,
        x.quantity,
        x.unit,
        materialKey(x.supplier ?? ''),
      ].join('|');
    // Counted, so two equal arrivals on one day in the file are both imported the first time.
    const recorded = new Map<string, number>();
    for (const r of await this.materials.receipts({}))
      recorded.set(same(r), (recorded.get(same(r)) ?? 0) + 1);

    const plan: { line: ImportLine; apply?: () => Promise<unknown> }[] = [];
    for (const r of rows) {
      const v = r.values;
      const item = {
        material: str(v.material),
        quantity: Number(v.quantity),
        unit: units.find(([, l]) => l === v.unit)![0],
        receivedOn: str(v.received_on),
        supplier: str(v.supplier) || null,
      };
      const line: ImportLine = {
        row: r.row,
        status: 'NEW',
        label: `${item.material} · ${item.quantity} ${UNIT_LABEL[item.unit]} · ${item.receivedOn}`,
        messages: [],
      };
      const entry: (typeof plan)[number] = { line };
      plan.push(entry);
      const key = materialKey(item.material);
      const kept = unitOf.get(key);
      if (item.receivedOn > todayIst())
        line.messages.push('Date received: cannot be in the future');
      if (kept && convertUnit(1, item.unit, kept) === null)
        line.messages.push(
          `Unit: ${item.material} is kept in ${UNIT_LABEL[kept]}; ${UNIT_LABEL[item.unit]} cannot be converted to it`,
        );
      if (line.messages.length) {
        line.status = 'ERROR';
        continue;
      }
      const left = recorded.get(same(item)) ?? 0;
      if (left > 0) {
        recorded.set(same(item), left - 1);
        line.status = 'SAME';
        line.messages.push('Already recorded');
        continue;
      }
      if (!kept) {
        unitOf.set(key, item.unit);
        line.messages.push('New material');
      }
      entry.apply = () =>
        this.materials.receive(
          {
            materialName: item.material,
            quantity: item.quantity,
            unit: item.unit,
            receivedOn: item.receivedOn,
            supplier: item.supplier ?? undefined,
            note: str(v.note) || undefined,
          },
          opts.actorId,
        );
    }
    return this.applyPlan(plan, opts.confirm);
  }

  private async applyPlan(
    plan: { line: ImportLine; apply?: () => Promise<unknown> }[],
    confirm: boolean,
  ) {
    let imported = 0;
    if (confirm) {
      for (const p of plan) {
        if (!p.apply) continue;
        try {
          await p.apply();
          imported++;
        } catch (e) {
          p.line.status = 'ERROR';
          p.line.messages.push(message(e));
        }
      }
    }
    return { lines: plan.map((p) => p.line), imported };
  }
}

export function assertKind(kind: string): ImportKind {
  if (!(IMPORT_KINDS as readonly string[]).includes(kind))
    throw new BadRequestException(
      `Unknown import "${kind}". Use one of: ${IMPORT_KINDS.join(', ')}`,
    );
  return kind as ImportKind;
}
