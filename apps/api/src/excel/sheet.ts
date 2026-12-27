import ExcelJS from 'exceljs';

import { cellValue } from '../customers/history-import/parser';
import { parseCsv } from '../inventory/opening-stock';

/**
 * TASK-21 WP-D: one Excel helper for every import template, upload and export.
 * - buildTemplate: styled header (required columns marked *), one grey italic example row
 *   the parser ignores, dropdowns, frozen header, widths, and a "How to fill" sheet.
 * - readUpload: .xlsx or .csv; skips the example row and blank rows; trims; converts numbers,
 *   dates and yes/no; every problem is "Row 7, Quantity: must be a whole number above 0".
 * - errorsWorkbook: the problems as an .xlsx to download.
 * - csvToXlsx: any CSV export as .xlsx with the same rows (Indian number and date formats).
 */

export type ColumnType = 'text' | 'int' | 'number' | 'date' | 'yesno' | 'enum';

export interface ColumnSpec {
  key: string;
  header: string;
  /** Other headers that mean the same column (docs/templates/product-master.xlsx). */
  aliases?: string[];
  type?: ColumnType;
  required?: boolean;
  /** Allowed values for 'enum' (case-insensitive on upload; stored as written here). */
  options?: string[];
  /** 'text' columns: a dropdown of suggestions; other values are still allowed. */
  suggest?: string[];
  /** 'int' and 'number': the smallest allowed value (exclusive when `above` is set). */
  min?: number;
  above?: boolean;
  maxLength?: number;
  help: string;
  example: string | number;
  width?: number;
}

export interface SheetSpec {
  sheet: string;
  title: string;
  columns: ColumnSpec[];
  /** Extra lines at the top of "How to fill". */
  intro?: string[];
}

export type CellOut = string | number | boolean | null;
export interface UploadRow {
  row: number;
  values: Record<string, CellOut>;
}
export interface CellError {
  row: number;
  column: string;
  message: string;
}

export const XLSX_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function uploadLimits() {
  const n = (v: string | undefined, d: number) =>
    Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d;
  return {
    maxBytes: n(process.env.IMPORT_MAX_BYTES, 5 * 1024 * 1024),
    maxRows: n(process.env.IMPORT_MAX_ROWS, 5000),
  };
}

const INK = 'FF2B2B2B';
const LEAF = 'FF4E5E3E';
const SAND = 'FFF6F1E7';
const GREY = 'FF8A8A8A';

const label = (c: ColumnSpec) => (c.required ? `${c.header} *` : c.header);
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\*/g, '')
    .replace(/[^a-z0-9]+/g, '');

function rule(c: ColumnSpec): string {
  switch (c.type) {
    case 'int':
      return c.above
        ? `A whole number above ${c.min ?? 0}.`
        : `A whole number${c.min !== undefined ? ` from ${c.min}` : ''}.`;
    case 'number':
      return c.above
        ? `A number above ${c.min ?? 0} (up to 2 decimals).`
        : `A number${c.min !== undefined ? ` from ${c.min}` : ''} (up to 2 decimals).`;
    case 'date':
      return 'A date: type it as 2027-03-31 or 31/03/2027, or pick it in Excel.';
    case 'yesno':
      return 'Yes or No (pick from the list).';
    case 'enum':
      return `One of: ${(c.options ?? []).join(', ')} (pick from the list).`;
    default:
      return c.maxLength ? `Text, up to ${c.maxLength} characters.` : 'Text.';
  }
}

/** A template: header row, a grey italic example row (ignored on upload), dropdowns, help sheet. */
export async function buildTemplate(spec: SheetSpec): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Bhini Naturals OPS';
  const ws = wb.addWorksheet(spec.sheet, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  ws.columns = spec.columns.map((c) => ({
    header: label(c),
    key: c.key,
    width: c.width ?? Math.min(40, Math.max(14, label(c).length + 4)),
  }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LEAF } };
  head.alignment = { vertical: 'middle' };
  head.height = 22;
  spec.columns.forEach((c, i) => {
    head.getCell(i + 1).note =
      `${c.required ? 'Required. ' : 'Optional. '}${rule(c)} ${c.help}`;
  });
  const ex = ws.addRow(spec.columns.map((c) => c.example));
  ex.font = { italic: true, color: { argb: GREY } };
  spec.columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    if (c.type === 'date') col.numFmt = 'yyyy-mm-dd';
    const list =
      c.type === 'yesno'
        ? ['Yes', 'No']
        : c.type === 'enum'
          ? c.options
          : c.suggest;
    if (!list?.length) return;
    // A list longer than Excel's 255-character limit goes on a hidden sheet.
    let formula = `"${list.join(',')}"`;
    if (formula.length > 250 || list.some((v) => v.includes(','))) {
      const name = `list_${c.key}`.slice(0, 31);
      const hidden = wb.addWorksheet(name, { state: 'veryHidden' });
      list.forEach((v, r) => (hidden.getCell(r + 1, 1).value = v));
      formula = `'${name}'!$A$1:$A$${list.length}`;
    }
    for (let r = 2; r <= 2001; r++) {
      ws.getCell(r, i + 1).dataValidation = {
        type: 'list',
        allowBlank: !c.required,
        formulae: [formula],
        showErrorMessage: true,
        errorStyle: 'warning',
        errorTitle: c.header,
        error: rule(c),
      };
    }
  });

  const help = wb.addWorksheet('How to fill');
  help.getColumn(1).width = 26;
  help.getColumn(2).width = 12;
  help.getColumn(3).width = 90;
  const lines = [
    spec.title,
    `Fill in the "${spec.sheet}" sheet, one row per line. Columns marked * are required.`,
    'Row 2 (grey, in italics) is an example: you can leave it, overwrite it or delete it. It is never imported.',
    'Do not rename or move the header row. Empty rows are skipped. Save as .xlsx (or .csv) and upload it.',
    ...(spec.intro ?? []),
  ];
  for (const l of lines) help.addRow([l]);
  help.getRow(1).font = { bold: true, size: 13, color: { argb: INK } };
  help.addRow([]);
  const hr = help.addRow(['Column', 'Required?', 'What to write']);
  hr.font = { bold: true };
  hr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SAND } };
  for (const c of spec.columns) {
    help.addRow([
      c.header,
      c.required ? 'Yes' : 'No',
      `${rule(c)} ${c.help} Example: ${c.example}`,
    ]);
  }
  help.getColumn(3).alignment = { wrapText: true, vertical: 'top' };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const isXlsx = (buf: Buffer, fileName: string) =>
  /\.xlsx$/i.test(fileName) || (buf[0] === 0x50 && buf[1] === 0x4b);

function isoDate(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y &&
    t.getUTCMonth() === m - 1 &&
    t.getUTCDate() === d
    ? t.toISOString().slice(0, 10)
    : null;
}

/** One cell → typed value, or a plain-words problem. */
export function convert(
  c: ColumnSpec,
  raw: unknown,
): { value: CellOut; error?: string } {
  if (raw instanceof Date) {
    if (c.type === 'date')
      return {
        value: isoDate(
          raw.getUTCFullYear(),
          raw.getUTCMonth() + 1,
          raw.getUTCDate(),
        ),
      };
    raw = raw.toISOString().slice(0, 10);
  }
  const v = cellValue(raw);
  const text = v === null ? '' : String(v).trim();
  if (!text)
    return c.required ? { value: null, error: 'is required' } : { value: null };
  switch (c.type) {
    case 'int':
    case 'number': {
      const num = typeof v === 'number' ? v : Number(text.replace(/,/g, ''));
      const whole = c.type === 'int';
      const bad = () => ({
        value: null,
        error: `must be ${whole ? 'a whole number' : 'a number'}${c.above ? ` above ${c.min ?? 0}` : c.min !== undefined ? ` of ${c.min} or more` : ''}`,
      });
      if (!Number.isFinite(num)) return bad();
      if (whole && !Number.isInteger(num)) return bad();
      if (!whole && Math.abs(num * 100 - Math.round(num * 100)) > 1e-6)
        return { value: null, error: 'can have at most 2 decimals' };
      if (c.min !== undefined && (c.above ? num <= c.min : num < c.min))
        return bad();
      return { value: num };
    }
    case 'date': {
      if (typeof v === 'number' && v > 20000 && v < 80000) {
        const t = new Date(Date.UTC(1899, 11, 30) + v * 864e5);
        return { value: t.toISOString().slice(0, 10) };
      }
      const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/.exec(text);
      const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
      const d = ymd
        ? isoDate(+ymd[1], +ymd[2], +ymd[3])
        : dmy
          ? isoDate(+dmy[3], +dmy[2], +dmy[1])
          : null;
      return d
        ? { value: d }
        : { value: null, error: 'must be a real date, like 2027-03-31' };
    }
    case 'yesno': {
      const t = text.toLowerCase();
      if (['yes', 'y', 'true', '1'].includes(t)) return { value: true };
      if (['no', 'n', 'false', '0'].includes(t)) return { value: false };
      return { value: null, error: 'must be Yes or No' };
    }
    case 'enum': {
      const hit = (c.options ?? []).find(
        (o) => o.toLowerCase() === text.toLowerCase(),
      );
      return hit !== undefined
        ? { value: hit }
        : {
            value: null,
            error: `must be one of: ${(c.options ?? []).join(', ')}`,
          };
    }
    default:
      if (c.maxLength && text.length > c.maxLength)
        return {
          value: null,
          error: `must be ${c.maxLength} characters or fewer`,
        };
      return { value: text };
  }
}

/** The cells of an upload (.xlsx or .csv), header row first; or why it can't be read. */
export async function readTable(
  buf: Buffer,
  fileName: string,
  sheet?: string,
  limits = uploadLimits(),
): Promise<{ table: unknown[][]; fatal?: string }> {
  const no = (fatal: string) => ({ table: [], fatal });
  if (buf.length > limits.maxBytes)
    return no(
      `The file is larger than ${Math.round(limits.maxBytes / 1024 / 1024)} MB. Split it into smaller files.`,
    );
  if (isXlsx(buf, fileName)) {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buf as unknown as ArrayBuffer);
    } catch {
      return no(
        'This is not a readable .xlsx file. Save it from Excel as .xlsx, or as .csv.',
      );
    }
    const ws =
      (sheet ? wb.getWorksheet(sheet) : undefined) ??
      wb.worksheets.find((w) => w.state === 'visible');
    if (!ws) return no('The file has no sheet to read.');
    const table: unknown[][] = [];
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      const vals = row.values as unknown[];
      table[n - 1] = vals.slice(1);
    });
    for (let i = 0; i < table.length; i++) table[i] ??= [];
    return { table };
  }
  if (/\.csv$/i.test(fileName) || !buf.includes(0))
    return { table: parseCsv(buf.toString('utf-8')) };
  return no('Upload an .xlsx or .csv file.');
}

/** Read an upload (.xlsx or .csv) against a spec. Row numbers are the sheet's own. */
export async function readUpload(
  buf: Buffer,
  fileName: string,
  spec: SheetSpec,
  limits = uploadLimits(),
): Promise<{
  rows: UploadRow[];
  errors: CellError[];
  /** Headers of columns this import has no place for. */
  ignored?: string[];
  fatal?: string;
}> {
  const { table, fatal } = await readTable(buf, fileName, spec.sheet, limits);
  if (fatal) return { rows: [], errors: [], fatal };
  const header = (table[0] ?? []).map((h) => norm(String(cellValue(h) ?? '')));
  const index = new Map<string, number>();
  const missing: string[] = [];
  for (const c of spec.columns) {
    const names = [c.header, c.key, ...(c.aliases ?? [])].map(norm);
    const at = header.findIndex((h) => names.includes(h));
    if (at >= 0) index.set(c.key, at);
    else if (c.required) missing.push(c.header);
  }
  if (missing.length)
    return {
      rows: [],
      errors: [],
      fatal: `Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Download the template and keep its header row.`,
    };
  const used = new Set(index.values());
  const ignored = (table[0] ?? [])
    .map((h) => String(cellValue(h) ?? '').trim())
    .filter((h, i) => h && !used.has(i));
  const exampleKey = spec.columns.map((c) => norm(String(c.example))).join('|');
  const rows: UploadRow[] = [];
  const errors: CellError[] = [];
  for (let i = 1; i < table.length; i++) {
    const raw = table[i];
    const cells = spec.columns.map((c) =>
      index.has(c.key) ? raw[index.get(c.key)!] : undefined,
    );
    const texts = cells.map((x) => {
      if (x instanceof Date) return x.toISOString().slice(0, 10);
      const v = cellValue(x);
      return v === null ? '' : String(v).trim();
    });
    if (texts.every((t) => !t)) continue;
    if (texts.map(norm).join('|') === exampleKey) continue;
    if (rows.length >= limits.maxRows)
      return {
        rows: [],
        errors: [],
        fatal: `The file has more than ${limits.maxRows} rows. Split it into smaller files.`,
      };
    const values: Record<string, CellOut> = {};
    spec.columns.forEach((c, k) => {
      const { value, error } = convert(c, cells[k]);
      values[c.key] = value;
      if (error) errors.push({ row: i + 1, column: c.header, message: error });
    });
    rows.push({ row: i + 1, values });
  }
  return { rows, errors, ignored };
}

export const errorText = (e: CellError) =>
  `Row ${e.row}, ${e.column}: ${e.message}`;

/** The problems of an upload as an .xlsx (Row, Column, Problem). */
export async function errorsWorkbook(errors: CellError[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Problems', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  ws.columns = [
    { header: 'Row', key: 'row', width: 8 },
    { header: 'Column', key: 'column', width: 24 },
    { header: 'Problem', key: 'message', width: 80 },
  ];
  ws.getRow(1).font = { bold: true };
  for (const e of errors) ws.addRow(e);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// Indian grouping (1,00,000) for whole numbers and 2-decimal amounts.
export const INR_INT =
  '[>=10000000]##\\,##\\,##\\,##0;[>=100000]##\\,##\\,##0;##,##0';
export const INR_DEC =
  '[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00';
const TEXT_HEADER = /phone|pincode|sku|\bid\b|number|code|mobile|batch/i;
const NUM = /^-?\d+(\.\d+)?$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z$/;

/** A CSV export as .xlsx: same header and rows, numbers and dates typed, frozen header. */
export async function csvToXlsx(
  csv: string,
  sheet = 'Export',
): Promise<Buffer> {
  const table = parseCsv(csv);
  const header = table[0] ?? [];
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheet.slice(0, 31), {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  ws.addRow(header);
  ws.getRow(1).font = { bold: true };
  const decimals = header.map((_, c) =>
    table
      .slice(1)
      .some((r) => NUM.test(r[c] ?? '') && (r[c] ?? '').includes('.')),
  );
  for (const r of table.slice(1)) {
    const row = ws.addRow(
      r.map((v, c) => {
        if (TEXT_HEADER.test(header[c] ?? '')) return v;
        if (NUM.test(v) && !/^-?0\d/.test(v)) return Number(v);
        if (DAY.test(v)) return new Date(`${v}T00:00:00Z`);
        if (STAMP.test(v)) return new Date(new Date(v).getTime() + 5.5 * 36e5);
        return v;
      }),
    );
    row.eachCell((cell, c) => {
      const v = r[c - 1] ?? '';
      if (typeof cell.value === 'number')
        cell.numFmt = decimals[c - 1] ? INR_DEC : INR_INT;
      else if (cell.value instanceof Date)
        cell.numFmt = DAY.test(v) ? 'dd-mm-yyyy' : 'dd-mm-yyyy hh:mm';
    });
  }
  header.forEach((h, c) => {
    const longest = Math.max(
      h.length,
      ...table.slice(1, 300).map((r) => (r[c] ?? '').length),
    );
    ws.getColumn(c + 1).width = Math.min(50, Math.max(10, longest + 2));
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** TASK-27: several tables in one .xlsx (the day report), each on its own sheet. */
export async function sheetsWorkbook(
  sheets: { name: string; rows: (string | number | null)[][] }[],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const used = new Set<string>();
  for (const { name, rows } of sheets) {
    const base = name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28) || 'Sheet';
    let title = base;
    for (let i = 2; used.has(title.toLowerCase()); i++) title = `${base} ${i}`;
    used.add(title.toLowerCase());
    const ws = wb.addWorksheet(title);
    for (const r of rows) ws.addRow(r);
    // A row whose second cell is text is a heading row.
    ws.eachRow((row) => {
      if (row.cellCount === 1 || typeof row.getCell(2).value === 'string')
        row.font = { bold: true };
    });
    const width = Math.max(1, ...rows.map((r) => r.length));
    for (let c = 0; c < width; c++)
      ws.getColumn(c + 1).width = Math.min(
        44,
        Math.max(
          9,
          ...rows
            .filter((r) => r.length > 1)
            .map((r) => String(r[c] ?? '').length + 2),
        ),
      );
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
