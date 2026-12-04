import ExcelJS from 'exceljs';

import {
  buildTemplate,
  csvToXlsx,
  errorText,
  errorsWorkbook,
  readUpload,
  SheetSpec,
} from './sheet';

/** TASK-21 WP-D: the shared Excel helper (template, parse, errors, limits, exports). */
const spec: SheetSpec = {
  sheet: 'Stock',
  title: 'Test template',
  columns: [
    {
      key: 'sku',
      header: 'SKU',
      required: true,
      help: 'Product code.',
      example: 'TEST-SKU-25G',
    },
    {
      key: 'qty',
      header: 'Quantity',
      type: 'int',
      min: 0,
      above: true,
      required: true,
      help: 'Units.',
      example: 24,
    },
    {
      key: 'expiry',
      header: 'Expiry date',
      type: 'date',
      required: true,
      help: 'Best before.',
      example: '2027-06-30',
    },
    {
      key: 'price',
      header: 'Price',
      type: 'number',
      min: 0,
      help: 'Rupees.',
      example: 120,
    },
    {
      key: 'web',
      header: 'On website',
      type: 'yesno',
      help: 'Show online.',
      example: 'No',
    },
    {
      key: 'unit',
      header: 'Unit',
      type: 'enum',
      options: ['G', 'ML', 'PCS'],
      help: 'Pack unit.',
      example: 'G',
    },
  ],
};

async function load(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  return wb;
}
const save = async (wb: ExcelJS.Workbook) =>
  Buffer.from(await wb.xlsx.writeBuffer());

describe('Excel helper (TASK-21 WP-D)', () => {
  it('template: marked header, grey italic example, dropdowns, frozen header, How to fill', async () => {
    const wb = await load(await buildTemplate(spec));
    const ws = wb.getWorksheet('Stock')!;
    expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual([
      'SKU *',
      'Quantity *',
      'Expiry date *',
      'Price',
      'On website',
      'Unit',
    ]);
    expect(ws.getRow(1).font?.bold).toBe(true);
    expect(ws.getCell('A2').value).toBe('TEST-SKU-25G');
    expect(ws.getRow(2).font?.italic).toBe(true);
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(ws.getCell('E5').dataValidation).toMatchObject({
      type: 'list',
      formulae: ['"Yes,No"'],
    });
    expect(ws.getCell('F5').dataValidation.formulae).toEqual(['"G,ML,PCS"']);
    expect(ws.getColumn(1).width).toBeGreaterThanOrEqual(14);
    const help = wb.getWorksheet('How to fill')!;
    const text = help
      .getSheetValues()
      .flat()
      .map((v) => (typeof v === 'string' ? v : ''))
      .join(' ');
    expect(text).toContain('Row 2 (grey, in italics) is an example');
    expect(text).toContain('A whole number above 0.');
    expect(text).toContain('One of: G, ML, PCS');
  });

  it('parse: skips the example and blank rows, trims, converts numbers, dates and Yes/No', async () => {
    const wb = await load(await buildTemplate(spec));
    const ws = wb.getWorksheet('Stock')!;
    ws.getRow(3).values = [
      '  LOT-A  ',
      '1,200',
      new Date(Date.UTC(2027, 2, 31)),
      99.5,
      'yes',
      'ml',
    ];
    ws.getRow(5).values = ['LOT-B', 5, '31/12/2027', '', 'No', 'PCS'];
    const r = await readUpload(await save(wb), 'stock.xlsx', spec);
    expect(r.fatal).toBeUndefined();
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      {
        row: 3,
        values: {
          sku: 'LOT-A',
          qty: 1200,
          expiry: '2027-03-31',
          price: 99.5,
          web: true,
          unit: 'ML',
        },
      },
      {
        row: 5,
        values: {
          sku: 'LOT-B',
          qty: 5,
          expiry: '2027-12-31',
          price: null,
          web: false,
          unit: 'PCS',
        },
      },
    ]);
  });

  it('errors: per row and column, in plain words, and as a downloadable .xlsx', async () => {
    const csv = [
      'sku,qty,expiry,price,web,unit',
      'TEST-SKU-25G,24,2027-06-30,120,No,G',
      'A,0,2027-02-30,1.234,maybe,KG',
      ',2.5,,,,',
    ].join('\n');
    const r = await readUpload(Buffer.from(csv), 'stock.csv', spec);
    expect(r.rows.map((x) => x.row)).toEqual([3, 4]);
    expect(r.errors.map(errorText)).toEqual([
      'Row 3, Quantity: must be a whole number above 0',
      'Row 3, Expiry date: must be a real date, like 2027-03-31',
      'Row 3, Price: can have at most 2 decimals',
      'Row 3, On website: must be Yes or No',
      'Row 3, Unit: must be one of: G, ML, PCS',
      'Row 4, SKU: is required',
      'Row 4, Quantity: must be a whole number above 0',
      'Row 4, Expiry date: is required',
    ]);
    const out = await load(await errorsWorkbook(r.errors));
    const ws = out.getWorksheet('Problems')!;
    expect(ws.rowCount).toBe(1 + r.errors.length);
    expect((ws.getRow(2).values as unknown[]).slice(1)).toEqual([
      3,
      'Quantity',
      'must be a whole number above 0',
    ]);
  });

  it('limits and header: size, rows and a missing column stop the upload with one message', async () => {
    const big = await readUpload(Buffer.alloc(2048, 'a'), 'x.csv', spec, {
      maxBytes: 1024,
      maxRows: 10,
    });
    expect(big.fatal).toMatch(/larger than/);
    const rows = [
      'sku,qty,expiry',
      ...Array.from({ length: 11 }, (_, i) => `S${i},1,2027-01-01`),
    ].join('\n');
    const many = await readUpload(Buffer.from(rows), 'x.csv', spec, {
      maxBytes: 1e6,
      maxRows: 10,
    });
    expect(many.fatal).toBe(
      'The file has more than 10 rows. Split it into smaller files.',
    );
    const miss = await readUpload(Buffer.from('sku,qty\nA,1'), 'x.csv', spec);
    expect(miss.fatal).toBe(
      'Missing column: Expiry date. Download the template and keep its header row.',
    );
    const junk = await readUpload(
      Buffer.from([0x50, 0x4b, 1, 2, 3]),
      'x.xlsx',
      spec,
    );
    expect(junk.fatal).toMatch(/not a readable \.xlsx/);
  });

  it('exports: CSV to .xlsx keeps every row; numbers and dates typed, codes and phones stay text', async () => {
    const csv = [
      'Order ID,Phone,Quantity,Amount,Date,Created At',
      'ab12,9000000101,3,"1,05,000.50",2026-11-30,2026-11-30T10:00:00.000Z',
      'cd34,0900,2,15.5,2026-12-01,2026-12-01T00:30:00.000Z',
      'Total,,5,,,',
    ].join('\n');
    const wb = await load(await csvToXlsx(csv, 'Orders'));
    const ws = wb.getWorksheet('Orders')!;
    expect(ws.rowCount).toBe(4);
    expect(ws.getCell('B2').value).toBe('9000000101');
    expect(ws.getCell('C2').value).toBe(3);
    expect(ws.getCell('D3').value).toBe(15.5);
    expect(ws.getCell('D3').numFmt).toContain('0.00');
    expect(ws.getCell('E2').value).toEqual(new Date('2026-11-30T00:00:00Z'));
    expect(ws.getCell('E2').numFmt).toBe('dd-mm-yyyy');
    expect(ws.getCell('F2').value).toEqual(new Date('2026-11-30T15:30:00Z'));
    expect(ws.getCell('C4').value).toBe(5);
    expect(ws.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
  });
});
