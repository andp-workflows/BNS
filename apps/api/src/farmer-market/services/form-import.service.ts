import { createHash } from 'crypto';

import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { productLabel } from '../../common/shared-stock';
import { cellValue } from '../../customers/history-import/parser';
import { nameKey } from '../../customers/match';
import { normalizePhone } from '../../customers/phone';
import { readTable } from '../../excel/sheet';
import { PrismaService } from '../../prisma/prisma.service';
import { MarketFlowService, mergeItems } from './market-flow.service';

/**
 * TASK-27: pre-orders from the file Google Forms exports.
 * Wide: one column per product, the cell is the quantity. Long: one row per item.
 * Columns are matched once and the matching is remembered (app_settings). The check and the
 * import are the same code in one transaction; the check rolls it back, so what the check says
 * is what the import does. The same answer is never added twice (importKey).
 */

const SETTING = 'market.formMapping';
const MAX_ROWS = 1000;

export type ColumnUse =
  | 'timestamp'
  | 'name'
  | 'phone'
  | 'pickup'
  | 'note'
  | 'product'
  | 'item'
  | 'quantity'
  | 'ignore';

export interface MappedColumn {
  index: number;
  header: string;
  use: ColumnUse;
  productId?: string | null;
}
export interface FormMapping {
  columns: MappedColumn[];
  /** Pickup point as written in the form → pickup point of this day (null = not matched). */
  pickupPoints: Record<string, string | null>;
  /** Long format: item as written → product. */
  items: Record<string, string | null>;
}
interface Remembered {
  columns: Record<string, { use: ColumnUse; productId?: string | null }>;
  /** Written in the form → the pickup point's name (days change, names stay). */
  pickupPoints: Record<string, string>;
  items: Record<string, string | null>;
}
interface Upload {
  buffer: Buffer;
  originalname: string;
}
export interface FormLine {
  row: number;
  customer: string;
  pickupPoint: string;
  items: string;
  status: 'NEW' | 'SAME' | 'PROBLEM';
  soldOut?: boolean;
  message: string;
}

const text = (v: unknown) => {
  if (v instanceof Date) return v.toISOString();
  const c = cellValue(v);
  return c === null ? '' : String(c).trim();
};
const key = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** "Order [Indigo Leaves Powder 100 gms: ₹260]" → "Indigo Leaves Powder 100 gms". */
export function formLabel(header: string) {
  const inner = /\[([^\]]+)\]/.exec(header)?.[1] ?? header;
  return inner
    .replace(/[:\-–(]?\s*(₹|rs\.?|inr)\s*[\d,.]+\s*(\/-)?\)?/gi, '')
    .replace(/[:\s]+$/, '')
    .trim();
}

const UNIT: Record<string, string> = {
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  gr: 'g',
  mls: 'ml',
  piece: 'pc',
  pieces: 'pc',
  pcs: 'pc',
  kgs: 'kg',
};
function words(s: string) {
  return new Set(
    key(s)
      .replace(/(\d)\s*([a-z]+)/g, '$1 $2')
      .split(' ')
      .filter(Boolean)
      .map((w) => UNIT[w] ?? w)
      .filter((w) => w !== 'pc')
      .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)),
  );
}

/** 0..1: how much two names share. A different number (25 g against 250 g) never matches. */
export function likeness(a: string, b: string) {
  const [x, y] = [words(a), words(b)];
  if (!x.size || !y.size) return 0;
  const nums = (s: Set<string>) =>
    [...s]
      .filter((w) => /^\d+$/.test(w))
      .sort()
      .join();
  if (nums(x) && nums(y) && nums(x) !== nums(y)) return 0;
  const shared = [...x].filter((w) => y.has(w)).length;
  return (2 * shared) / (x.size + y.size);
}

function best<T>(value: string, list: T[], label: (t: T) => string) {
  const ranked = list
    .map((t) => ({ t, score: likeness(value, label(t)) }))
    .sort((a, b) => b.score - a.score);
  const top = ranked[0];
  if (!top || top.score < 0.5) return { match: null, sure: false };
  return {
    match: top.t,
    // Sure only when the names are the same words and nothing else is as close.
    sure: top.score > 0.99 && !(ranked[1] && ranked[1].score > 0.99),
  };
}

/** "2", "2 pcs", "2.0" → 2; "" and "0" → 0; anything else → null. */
export function formQuantity(raw: unknown): number | null {
  const t = text(raw);
  if (!t || /^(none|no|nil|na|n\/a|-)$/i.test(t)) return 0;
  const m =
    /^(\d+(?:\.\d{1,2})?)\s*(pcs?|pieces?|nos?|qty|packets?)?\.?$/i.exec(t);
  return m ? Number(m[1]) : null;
}

class DryRunDone extends Error {}

@Injectable()
export class FormImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flow: MarketFlowService,
  ) {}

  private async open(marketDayId: string) {
    const day = await this.prisma.marketDay.findUnique({
      where: { id: marketDayId },
      include: {
        pickupPoints: { orderBy: { sortOrder: 'asc' } },
        products: { include: { product: true } },
      },
    });
    if (!day) throw new NotFoundException('Market day not found');
    if (day.status !== 'DRAFT')
      throw new ConflictException(
        day.status === 'CLOSED'
          ? 'This market day is closed.'
          : 'This market has started, so no new pre-orders. Sell it as a walk-in instead.',
      );
    const products = day.products.length
      ? day.products.map((p) => p.product)
      : await this.prisma.product.findMany({ where: { isActive: true } });
    return { day, products };
  }

  private async read(file: Upload) {
    const { table, fatal } = await readTable(file.buffer, file.originalname);
    if (fatal) throw new BadRequestException(fatal);
    const header = (table[0] ?? []).map((h) => text(h));
    if (header.filter(Boolean).length < 2)
      throw new BadRequestException(
        'The first row must hold the questions of your form. Download the answers from Google Forms and upload that file unchanged.',
      );
    const rows = table
      .map((cells, i) => ({ row: i + 1, cells }))
      .slice(1)
      .filter((r) => r.cells.some((c) => text(c)));
    if (rows.length > MAX_ROWS)
      throw new BadRequestException(
        `The file has more than ${MAX_ROWS} answers. Split it into smaller files.`,
      );
    return { header, rows };
  }

  private async remembered(): Promise<Remembered> {
    const s = await this.prisma.appSetting.findUnique({
      where: { key: SETTING },
    });
    return {
      columns: {},
      pickupPoints: {},
      items: {},
      ...((s?.value as Partial<Remembered> | null) ?? {}),
    };
  }

  /** Step 1: what each column seems to be, and what still needs a person's eye. */
  async preview(marketDayId: string, file: Upload) {
    const { day, products } = await this.open(marketDayId);
    const { header, rows } = await this.read(file);
    const old = await this.remembered();
    const known = (id?: string | null) => products.some((p) => p.id === id);
    const taken = new Set<ColumnUse>();
    const guess = (h: string): ColumnUse => {
      const k = key(h);
      const once = (u: ColumnUse) =>
        taken.has(u) ? 'product' : (taken.add(u), u);
      if (/^(timestamp|submitted|time stamp)/.test(k)) return once('timestamp');
      if (/\[/.test(h)) return 'product';
      if (/(mobile|phone|whatsapp|contact)/.test(k)) return once('phone');
      if (/(pick ?up|collect|location|venue)/.test(k)) return once('pickup');
      if (/(^|your |full |customer )name$/.test(k) || k === 'name')
        return once('name');
      if (/^(qty|quantity|how many)/.test(k)) return once('quantity');
      if (/^(item|product)( name)?$/.test(k)) return once('item');
      if (/(note|comment|instruction|remark|request)/.test(k))
        return once('note');
      if (/(email|e mail|address|username|total|amount)/.test(k))
        return 'ignore';
      return 'product';
    };
    const columns = header.map((h, index) => {
      const mem = old.columns[key(h)];
      const use = !h ? 'ignore' : (mem?.use ?? guess(h));
      if (mem) taken.add(use);
      const sample = rows
        .map((r) => text(r.cells[index]))
        .filter(Boolean)
        .slice(0, 3);
      if (use !== 'product')
        return { index, header: h, use, productId: null, sure: true, sample };
      if (mem && known(mem.productId))
        return {
          index,
          header: h,
          use,
          productId: mem.productId!,
          sure: true,
          sample,
        };
      const m = best(formLabel(h), products, (p) => productLabel(p));
      return {
        index,
        header: h,
        use,
        productId: m.match?.id ?? null,
        sure: m.sure,
        sample,
      };
    });
    const values = (use: ColumnUse) => {
      const c = columns.find((x) => x.use === use);
      return c
        ? [
            ...new Set(rows.map((r) => text(r.cells[c.index])).filter(Boolean)),
          ].slice(0, 200)
        : [];
    };
    const pickupPoints = values('pickup').map((value) => {
      const mem = day.pickupPoints.find(
        (p) => key(p.name) === key(old.pickupPoints[key(value)] ?? value),
      );
      if (mem) return { value, pickupPointId: mem.id, sure: true };
      const m = best(value, day.pickupPoints, (p) => p.name);
      const inside = day.pickupPoints.filter((p) =>
        key(value).includes(key(p.name)),
      );
      const hit = inside.length === 1 ? inside[0] : m.match;
      return {
        value,
        pickupPointId: hit?.id ?? null,
        sure: inside.length === 1 || m.sure,
      };
    });
    const items = values('item').map((value) => {
      const mem = old.items[key(value)];
      if (known(mem)) return { value, productId: mem!, sure: true };
      const m = best(formLabel(value), products, (p) => productLabel(p));
      return { value, productId: m.match?.id ?? null, sure: m.sure };
    });
    const missing = (['name', 'phone', 'pickup'] as const).filter(
      (u) => !columns.some((c) => c.use === u),
    );
    return {
      fileName: file.originalname,
      answers: rows.length,
      columns,
      pickupPoints,
      items,
      missing,
      products: products.map((p) => ({ id: p.id, label: productLabel(p) })),
      needsYou:
        missing.length +
        [...columns, ...pickupPoints, ...items].filter((x) => !x.sure).length,
    };
  }

  /** Step 2 (check) and 3 (import): the same run, rolled back for a check. */
  async run(
    marketDayId: string,
    file: Upload,
    mapping: FormMapping,
    opts: { confirm: boolean; actorId: string },
  ) {
    const { day, products } = await this.open(marketDayId);
    const { header, rows } = await this.read(file);
    this.checkMapping(mapping, header);
    const col = (u: ColumnUse) =>
      mapping.columns.find((c) => c.use === u)?.index ?? -1;
    const at = (cells: unknown[], u: ColumnUse) =>
      col(u) < 0 ? '' : text(cells[col(u)]);
    const label = new Map(products.map((p) => [p.id, productLabel(p)]));
    const productCols = mapping.columns.filter((c) => c.use === 'product');
    const long = col('item') >= 0;

    interface Entry {
      line: FormLine;
      name: string;
      phone: string;
      stamp: string;
      note: string;
      pickupPointId?: string;
      items: { productId: string; quantity: number }[];
      problems: string[];
    }
    const entries: Entry[] = [];
    const groups = new Map<string, Entry>();
    for (const { row, cells } of rows) {
      const name = at(cells, 'name');
      const phone = at(cells, 'phone');
      const stamp = at(cells, 'timestamp');
      const place = at(cells, 'pickup');
      const problems: string[] = [];
      const items: Entry['items'] = [];
      const take = (
        productId: string | null | undefined,
        written: string,
        raw: unknown,
      ) => {
        const q = formQuantity(raw);
        if (q === 0) return;
        if (q === null)
          problems.push(
            `"${text(raw)}" is not a quantity for ${formLabel(written)}`,
          );
        else if (!productId || !label.has(productId))
          problems.push(
            `${formLabel(written)} is not matched to a product of this market`,
          );
        else items.push({ productId, quantity: q });
      };
      if (long)
        take(
          mapping.items[at(cells, 'item')],
          at(cells, 'item'),
          col('quantity') < 0 ? '1' : cells[col('quantity')],
        );
      else
        for (const c of productCols)
          take(c.productId, c.header, cells[c.index]);

      const id = `${stamp}|${normalizePhone(phone) ?? phone}|${nameKey(name)}`;
      const open = long ? groups.get(id) : undefined;
      if (open) {
        open.items.push(...items);
        open.problems.push(...problems);
        continue;
      }
      const pickupPointId = mapping.pickupPoints[place] ?? undefined;
      if (!name) problems.push('The name is empty');
      if (!normalizePhone(phone))
        problems.push(
          phone
            ? `"${phone}" is not a 10-digit mobile number`
            : 'The mobile number is empty',
        );
      if (!pickupPointId)
        problems.push(
          place
            ? `"${place}" is not a pickup point of this market day`
            : 'No pickup point chosen',
        );
      const entry: Entry = {
        line: {
          row,
          customer: name || phone || `Row ${row}`,
          pickupPoint:
            day.pickupPoints.find((p) => p.id === pickupPointId)?.name ?? place,
          items: '',
          status: 'NEW',
          message: '',
        },
        name,
        phone,
        stamp,
        note: at(cells, 'note'),
        pickupPointId,
        items,
        problems,
      };
      entries.push(entry);
      if (long) groups.set(id, entry);
    }

    const existing = await this.prisma.farmerMarketOrder.findMany({
      where: { marketDayId, orderType: 'PRE_ORDER' },
      select: {
        importKey: true,
        customerPhone: true,
        customerName: true,
        status: true,
      },
    });
    const keys = new Set(existing.map((e) => e.importKey).filter(Boolean));
    const who = (phone: string | null, name: string) =>
      `${normalizePhone(phone) ?? ''}|${nameKey(name)}`;
    const ordered = new Set(
      existing
        .filter((e) => e.status !== 'CANCELLED')
        .map((e) => who(e.customerPhone, e.customerName ?? '')),
    );

    const work = async (tx: Prisma.TransactionClient) => {
      for (const e of entries) {
        e.items = mergeItems(e.items);
        e.line.items = e.items
          .map((i) => `${i.quantity} × ${label.get(i.productId)}`)
          .join(', ');
        const importKey = createHash('sha256')
          .update(who(e.phone, e.name) + '|' + e.stamp)
          .digest('hex')
          .slice(0, 40);
        if (keys.has(importKey)) {
          e.line.status = 'SAME';
          e.line.message = 'Already imported';
          continue;
        }
        if (!e.items.length && !e.problems.length)
          e.problems.push('No products chosen');
        if (!e.problems.length && ordered.has(who(e.phone, e.name)))
          e.problems.push(
            `${e.name} already has a pre-order from an earlier answer. If this one corrects it, edit that pre-order`,
          );
        if (e.problems.length) {
          e.line.status = 'PROBLEM';
          e.line.message = `${e.problems.join('. ')}.`;
          continue;
        }
        await tx.$executeRaw`SAVEPOINT answer`;
        try {
          await this.flow.createPreOrderTx(
            tx,
            marketDayId,
            {
              customerName: e.name.slice(0, 100),
              customerPhone: normalizePhone(e.phone)!,
              pickupPointId: e.pickupPointId,
              items: e.items,
              note: e.note.slice(0, 300) || undefined,
              importKey,
            },
            opts.actorId,
          );
          keys.add(importKey);
          ordered.add(who(e.phone, e.name));
          e.line.message = opts.confirm ? 'Added' : 'Will be added';
        } catch (error) {
          // Refused by a rule (sold out, limit): this answer only; the rest goes on.
          if (!(error instanceof HttpException)) throw error;
          await tx.$executeRaw`ROLLBACK TO SAVEPOINT answer`;
          e.line.status = 'PROBLEM';
          e.line.soldOut = /left|sold out/.test(error.message);
          e.line.message = `${error.message} Nothing is kept for this customer yet.`;
        }
      }
      if (!opts.confirm) throw new DryRunDone();
      await this.remember(tx, mapping, day.pickupPoints, opts.actorId);
    };
    try {
      await this.prisma.$transaction(work, {
        timeout: 180_000,
        maxWait: 30_000,
      });
    } catch (e) {
      if (!(e instanceof DryRunDone)) throw e;
    }
    const lines = entries.map((e) => e.line);
    const n = (s: FormLine['status']) =>
      lines.filter((l) => l.status === s).length;
    return {
      dryRun: !opts.confirm,
      summary: {
        answers: lines.length,
        new: n('NEW'),
        same: n('SAME'),
        problems: n('PROBLEM'),
      },
      lines,
    };
  }

  private checkMapping(m: FormMapping, header: string[]) {
    if (
      !m ||
      !Array.isArray(m.columns) ||
      m.columns.some((c) => header[c.index] !== c.header)
    )
      throw new BadRequestException(
        'The columns don’t belong to this file. Choose the file again.',
      );
    m.pickupPoints ??= {};
    m.items ??= {};
    const need: [ColumnUse, string][] = [
      ['name', 'customer’s name'],
      ['phone', 'mobile number'],
      ['pickup', 'pickup point'],
    ];
    for (const [use, say] of need)
      if (!m.columns.some((c) => c.use === use))
        throw new BadRequestException(`Choose the column with the ${say}.`);
    const products = m.columns
      .filter((c) => c.use === 'product' && c.productId)
      .map((c) => c.productId);
    if (new Set(products).size !== products.length)
      throw new BadRequestException(
        'Two columns are matched to the same product. Change one of them.',
      );
    if (!products.length && !m.columns.some((c) => c.use === 'item'))
      throw new BadRequestException('Match at least one column to a product.');
  }

  private async remember(
    tx: Prisma.TransactionClient,
    m: FormMapping,
    points: { id: string; name: string }[],
    actorId: string,
  ) {
    const old = await this.remembered();
    for (const c of m.columns)
      if (c.header)
        old.columns[key(c.header)] = {
          use: c.use,
          productId: c.productId ?? null,
        };
    for (const [written, id] of Object.entries(m.pickupPoints)) {
      const p = points.find((x) => x.id === id);
      if (p) old.pickupPoints[key(written)] = p.name;
    }
    for (const [written, id] of Object.entries(m.items))
      old.items[key(written)] = id;
    const value = old as unknown as Prisma.InputJsonValue;
    await tx.appSetting.upsert({
      where: { key: SETTING },
      create: { key: SETTING, value, updatedById: actorId },
      update: { value, updatedById: actorId },
    });
  }
}
