import {
  ReceiptCell,
  ReceiptRow,
  dedupeReceipts,
  detectReceipt,
  isFilled,
  receiptTabs,
  rowFlags,
} from './receipt-book';

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const cell = (col: number, value: unknown, filled = false): ReceiptCell => ({
  col,
  value,
  filled,
});

describe('receipt detection', () => {
  it('finds date | receipt no | amount | name, then channel and gift note', () => {
    const r = detectReceipt([
      cell(1, d('2025-01-03')),
      cell(2, 5954),
      cell(3, 450),
      cell(4, 'Test  Person'),
      cell(5, 'Bhini Naturals'),
      cell(6, 'gift:neem oatmilk'),
    ]);
    expect(r).toMatchObject({
      receiptNo: 5954,
      amount: 450,
      name: 'Test Person',
      channel: 'Bhini Naturals',
      giftNote: 'gift:neem oatmilk',
      highlighted: false,
    });
  });

  it('takes only the FIRST match in a row', () => {
    const r = detectReceipt([
      cell(1, d('2023-02-01')),
      cell(2, 3801),
      cell(3, 100),
      cell(4, 'First'),
      cell(9, d('2023-02-02')),
      cell(10, 3802),
      cell(11, 200),
      cell(12, 'Second'),
    ]);
    expect(r?.receiptNo).toBe(3801);
  });

  it('rejects ledger-like rows and out-of-range numbers', () => {
    // balance | expense | "------" is not a receipt
    expect(
      detectReceipt([
        cell(1, d('2020-01-01')),
        cell(2, 25000),
        cell(3, 500),
        cell(4, '------'),
      ]),
    ).toBeNull();
    expect(
      detectReceipt([
        cell(1, d('2020-01-01')),
        cell(2, 999),
        cell(3, 500),
        cell(4, 'Name'),
      ]),
    ).toBeNull();
    expect(
      detectReceipt([
        cell(1, d('2020-01-01')),
        cell(2, 1500.5),
        cell(3, 500),
        cell(4, 'Name'),
      ]),
    ).toBeNull();
    expect(
      detectReceipt([
        cell(1, d('2020-01-01')),
        cell(2, 1500),
        cell(3, 0),
        cell(4, 'Name'),
      ]),
    ).toBeNull();
    expect(
      detectReceipt([
        cell(1, '2020-01-01'),
        cell(2, 1500),
        cell(3, 10),
        cell(4, 'Name'),
      ]),
    ).toBeNull();
  });

  it('accepts a blank name (no-name) and detects highlighted cells', () => {
    const r = detectReceipt([
      cell(1, d('2024-05-01'), true),
      cell(2, 4900),
      cell(3, 300),
    ]);
    expect(r).toMatchObject({ name: null, highlighted: true });
  });

  it('picks receipt tabs: HDFC only, else every "inves" tab (incl. INVESMENT typo)', () => {
    expect(
      receiptTabs(['investment sheet', ' Finished Goods', 'HDFC']),
    ).toEqual(['HDFC']);
    expect(
      receiptTabs([
        '2018',
        '2020-investment',
        '2021-INVESMENT',
        'Monthly sales',
      ]),
    ).toEqual(['2020-investment', '2021-INVESMENT']);
  });
});

describe('colour detection', () => {
  it.each([
    [
      { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } },
      true,
    ],
    [{ type: 'pattern', pattern: 'solid', fgColor: { theme: 5 } }, true],
    [
      { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } },
      false,
    ],
    [{ type: 'pattern', pattern: 'none' }, false],
    [{ type: 'pattern', pattern: 'solid', fgColor: { indexed: 64 } }, false],
    [undefined, false],
  ])('%j -> %s', (fill, expected) => {
    expect(isFilled(fill)).toBe(expected);
  });
});

describe('flags', () => {
  const now = d('2026-11-15');
  it('suspicious-date, large-amount, no-name, highlighted', () => {
    expect(
      rowFlags(
        {
          date: d('2014-03-01'),
          amount: 60000,
          name: null,
          highlighted: true,
          tabYear: 2023,
        },
        now,
      ),
    ).toEqual([
      'suspicious-date',
      'large-amount',
      'no-name',
      'highlighted-in-sheet',
    ]);
    expect(
      rowFlags(
        {
          date: d('2024-01-02'),
          amount: 500,
          name: 'X',
          highlighted: false,
          tabYear: 2023,
        },
        now,
      ),
    ).toEqual([]);
    // tabs without a year (HDFC): outside 2016..now
    expect(
      rowFlags(
        {
          date: d('1936-01-01'),
          amount: 500,
          name: 'X',
          highlighted: false,
          tabYear: null,
        },
        now,
      ),
    ).toEqual(['suspicious-date']);
  });
});

describe('dedupe across tabs', () => {
  const row = (
    tab: string,
    rowNumber: number,
    receiptNo: number,
    iso: string,
    amount: number,
  ): ReceiptRow => ({
    file:
      tab === 'HDFC'
        ? 'ERP INVESTMENT SHEET.xlsx'
        : 'ERP MONTHLY SALES INVESTMENT DATA.xlsx',
    tab,
    tabYear: tab === 'HDFC' ? null : 2025,
    rowNumber,
    date: d(iso),
    receiptNo,
    amount,
    name: 'Test',
    channel: null,
    giftNote: null,
    highlighted: false,
  });

  it('same receipt in a year tab and HDFC counts once and records the other tab', () => {
    const { kept, duplicates } = dedupeReceipts([
      row('2025-INVESTMENT', 2, 5000, '2025-01-02', 450),
      row('HDFC', 7, 5000, '2025-01-02', 450),
      row('HDFC', 8, 5001, '2025-01-03', 300),
    ]);
    expect(kept).toHaveLength(2);
    expect(duplicates).toHaveLength(1);
    expect(kept[0].flags).toContain('also-in:HDFC');
  });

  it('a reused receipt number with a different date/amount is kept and flagged', () => {
    const { kept, duplicates } = dedupeReceipts([
      row('2025-INVESTMENT', 2, 2625, '2025-01-02', 450),
      row('2025-INVESTMENT', 90, 2625, '2025-06-02', 800),
      row('HDFC', 9, 2625, '2025-09-09', 120),
    ]);
    expect(duplicates).toHaveLength(0);
    expect(kept).toHaveLength(3);
    kept.forEach((k) => expect(k.flags).toContain('receipt-no-reused'));
  });
});
