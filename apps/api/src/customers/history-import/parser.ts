import type { Worksheet } from 'exceljs';

import { asString } from '../phone';

/** Historical sheet parsing. Pure functions; no DB access. */

export interface ParsedFileName {
  marketName: string;
  marketDate: Date;
}

/** "ERP <Market> <D-M-YYYY>.xlsx" -> market name + date (UTC midnight). */
export function parseFileName(fileName: string): ParsedFileName | null {
  const match = /^ERP\s+(.+?)\s+(\d{1,2})-(\d{1,2})-(\d{4})\.xlsx$/i.exec(
    fileName.trim(),
  );
  if (!match) return null;
  const [, market, d, m, y] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (
    date.getUTCFullYear() !== Number(y) ||
    date.getUTCMonth() !== Number(m) - 1 ||
    date.getUTCDate() !== Number(d)
  ) {
    return null;
  }
  return { marketName: market.trim(), marketDate: date };
}

export interface ParsedHeader {
  rawProductLabel: string;
  parsedFamily: string;
  parsedSize: string | null;
  unitPrice: number;
}

const SIZE_RE = /(\d+(?:\.\d+)?)\s*(gms|gm|g|kgs|kg|ml|ltr|l|pcs|pc|nos)\b\.?/i;

/**
 * Product column headers seen in the sheets:
 *   "[Label: ₹price]", "LABEL [Label: ₹price]", "Label 50g: ₹110]"
 * unitPrice = number after ₹; rawProductLabel = trimmed header;
 * parsedFamily = label text before the size/price; parsedSize = "50g", "90gm"... if present.
 */
export function parseProductHeader(header: unknown): ParsedHeader | null {
  const raw = asString(header).replace(/\s+/g, ' ').trim();
  if (!raw) return null;

  const price = /₹\s*([0-9][0-9,]*(?:\.[0-9]+)?)/.exec(raw);
  if (!price) return null;
  const unitPrice = Number(price[1].replace(/,/g, ''));
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return null;

  // Label lives inside the last "[" (if any), before the ":" / "₹".
  let label = raw.includes('[') ? raw.slice(raw.lastIndexOf('[') + 1) : raw;
  label = label.split('₹')[0];
  label = label
    .replace(/[\]:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!label) {
    label = raw.split('[')[0].trim();
  }

  const size = SIZE_RE.exec(label);
  let parsedSize: string | null = null;
  let family = label;
  if (size) {
    parsedSize = `${size[1]}${size[2].toLowerCase()}`;
    family =
      label.slice(0, size.index).trim() || label.replace(size[0], '').trim();
  }
  family = family.replace(/[-–,(]+$/, '').trim();

  return {
    rawProductLabel: raw,
    parsedFamily: family || label,
    parsedSize,
    unitPrice,
  };
}

export type PaymentStatus = 'PAID' | 'PENDING' | 'UNKNOWN';
export type PaymentMode = 'CASH' | 'UPI' | 'UNKNOWN';

// Explicit "money not collected" notes win over payment words in the same note
// (e.g. "didn't collect cash"). ’ and ' are treated the same.
const NOT_COLLECTED =
  /didn'?t collect|not collected|to collect|\bask\b|\bbaki\b/;

export function mapPaymentStatus(raw: unknown): PaymentStatus {
  const text = asString(raw).toLowerCase().replace(/[’‘`]/g, "'").trim();
  if (!text) return 'UNKNOWN';
  if (NOT_COLLECTED.test(text)) return 'PENDING';
  if (/recd|paid|cash|gpay|upi/.test(text)) return 'PAID';
  if (/pend|due|baaki|credit/.test(text)) return 'PENDING';
  return 'UNKNOWN';
}

export function mapPaymentMode(raw: unknown): PaymentMode {
  const text = asString(raw).toLowerCase();
  if (/cash/.test(text)) return 'CASH';
  if (/gpay|upi|phonepe|paytm/.test(text)) return 'UPI';
  return 'UNKNOWN';
}

/** Flatten exceljs cell values (formula results, rich text, hyperlinks). */
export function cellValue(value: unknown): string | number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return value.trim() === '' ? null : value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if ('result' in v) return cellValue(v.result);
    if ('richText' in v && Array.isArray(v.richText)) {
      return cellValue(
        (v.richText as { text: string }[]).map((t) => t.text).join(''),
      );
    }
    if ('text' in v) return cellValue(v.text);
    if ('error' in v) return null;
  }
  return null;
}

export function toNumber(value: unknown): number {
  const v = cellValue(value);
  if (v === null) return 0;
  if (typeof v === 'number') return v;
  const n = Number(String(v).replace(/[₹,\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function asText(value: unknown): string | null {
  const v = cellValue(value);
  if (v === null) return null;
  const text = String(v).trim();
  return text ? text : null;
}

export interface ParsedLine extends ParsedHeader {
  quantity: number;
  lineTotal: number;
}

export interface ParsedRow {
  rowNumber: number;
  srNo: string | null;
  name: string | null;
  contact: string | null;
  pickUpPoint: string | null;
  total: number;
  paymentRaw: string | null;
  paymentStatus: PaymentStatus;
  paymentMode: PaymentMode;
  anonymous: boolean;
  lines: ParsedLine[];
  lineSum: number;
  totalMismatch: boolean;
}

export interface ParsedSheet {
  sheetName: string;
  headerRow: number;
  productHeaders: ParsedHeader[];
  unparsedHeaders: string[];
  rows: ParsedRow[];
  skippedTotalsRows: number;
}

/**
 * The billing sheet is the one whose name starts with "hor" (Horizontal,
 * Horzontal...). Workbooks without one (pre-order forms) are skipped, not failed.
 */
export function findHorizontalSheet<T extends { name: string }>(
  sheets: T[],
): T | undefined {
  const name = (s: T) => s.name.trim().toLowerCase();
  return (
    sheets.find((s) => name(s) === 'horizontal') ??
    sheets.find((s) => name(s) === 'horzontal') ??
    sheets.find((s) => name(s).startsWith('hor'))
  );
}

export const SKIPPED_NO_BILLING_SHEET =
  'skipped: pre-order form only, no billing sheet';

export function parseWorksheet(sheet: Worksheet): ParsedSheet {
  const rowValues = (r: number): unknown[] => {
    const values = sheet.getRow(r).values as unknown[];
    return Array.isArray(values) ? values : [];
  };

  // Locate header row: has "Name" and "Total".
  let headerRow = 0;
  const maxScan = Math.min(sheet.rowCount, 15);
  for (let r = 1; r <= maxScan; r++) {
    const texts = rowValues(r).map((v) =>
      String(asText(v) ?? '').toLowerCase(),
    );
    if (texts.some((t) => t === 'name') && texts.some((t) => t === 'total')) {
      headerRow = r;
      break;
    }
  }
  if (!headerRow) {
    throw new Error(
      `Sheet "${sheet.name}": header row with Name/Total not found`,
    );
  }

  const header = rowValues(headerRow);
  const col = { sr: -1, name: -1, contact: -1, pick: -1, total: -1 };
  header.forEach((v, i) => {
    const t = String(asText(v) ?? '').toLowerCase();
    if (col.sr < 0 && /^sr\.?\s*no/.test(t)) col.sr = i;
    else if (col.name < 0 && t === 'name') col.name = i;
    else if (col.contact < 0 && /contact/.test(t)) col.contact = i;
    else if (col.pick < 0 && /pick/.test(t)) col.pick = i;
    else if (col.total < 0 && t === 'total') col.total = i;
  });
  const paymentCol = col.total + 1;
  const firstProduct = Math.max(col.sr, col.name, col.contact, col.pick) + 1;

  const productCols: { index: number; header: ParsedHeader }[] = [];
  const unparsedHeaders: string[] = [];
  for (let i = firstProduct; i < col.total; i++) {
    const text = asText(header[i]);
    if (!text) continue;
    const parsed = parseProductHeader(text);
    if (parsed) productCols.push({ index: i, header: parsed });
    else unparsedHeaders.push(text);
  }

  const rows: ParsedRow[] = [];
  let skippedTotalsRows = 0;
  let seenData = false;

  for (let r = headerRow + 1; r <= sheet.rowCount; r++) {
    const values = rowValues(r);
    const isEmpty = values.every((v) => cellValue(v) === null);
    if (isEmpty) {
      if (seenData) break;
      continue;
    }

    const srNo = asText(values[col.sr]);
    const name = col.name >= 0 ? asText(values[col.name]) : null;
    const contactCell =
      col.contact >= 0 ? cellValue(values[col.contact]) : null;
    const contact =
      contactCell === null
        ? null
        : typeof contactCell === 'number'
          ? String(Math.round(contactCell))
          : String(contactCell).trim() || null;
    const total = toNumber(values[col.total]);

    const productQty = productCols.map((p) => ({
      ...p,
      qty: toNumber(values[p.index]),
    }));
    const hasProductNumbers = productQty.some((p) => p.qty !== 0);

    // Column-total rows: no Sr.No. and no Name, but numbers in product columns.
    if (!srNo && !name && !contact && hasProductNumbers) {
      skippedTotalsRows++;
      continue;
    }

    if (!(total > 0)) continue;
    seenData = true;

    const anonymous = !name && !contact;
    const lines: ParsedLine[] = productQty
      .filter((p) => p.qty > 0)
      .map((p) => ({
        ...p.header,
        quantity: p.qty,
        lineTotal: Math.round(p.qty * p.header.unitPrice * 100) / 100,
      }));
    const lineSum =
      Math.round(lines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100;
    const paymentRaw =
      paymentCol < header.length + 5 ? asText(values[paymentCol]) : null;

    rows.push({
      rowNumber: r,
      srNo,
      name,
      contact,
      pickUpPoint: col.pick >= 0 ? asText(values[col.pick]) : null,
      total: Math.round(total * 100) / 100,
      paymentRaw,
      paymentStatus: mapPaymentStatus(paymentRaw),
      paymentMode: mapPaymentMode(paymentRaw),
      anonymous,
      lines: anonymous ? [] : lines,
      lineSum,
      totalMismatch: Math.abs(lineSum - total) > 1,
    });
  }

  return {
    sheetName: sheet.name,
    headerRow,
    productHeaders: productCols.map((p) => p.header),
    unparsedHeaders,
    rows,
    skippedTotalsRows,
  };
}
