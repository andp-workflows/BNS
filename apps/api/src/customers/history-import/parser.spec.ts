import { chooseBillingSheet } from './importer';
import {
  findHorizontalSheet,
  mapPaymentMode,
  mapPaymentStatus,
  parseFileName,
  parseProductHeader,
} from './parser';

describe('parseProductHeader', () => {
  it.each([
    // [Label: ₹price]
    ['[Neem Comb: ₹150]', 'Neem Comb', null, 150],
    // LABEL [Label: ₹price]
    ['SOAP [Rose Soap 100g: ₹120]', 'Rose Soap', '100g', 120],
    // Label 50g: ₹110]   (missing opening bracket)
    ['Ubtan 50g: ₹110]', 'Ubtan', '50g', 110],
    // gm unit
    ['[Hair Oil 90gm: ₹250]', 'Hair Oil', '90gm', 250],
    // space between number and unit, decimals in price
    ['LIP [Lip Balm 10 g: ₹ 75.50]', 'Lip Balm', '10g', 75.5],
    // ml unit, thousands separator
    ['[Kumkumadi Oil 30ml: ₹1,200]', 'Kumkumadi Oil', '30ml', 1200],
  ])('%s', (header, family, size, price) => {
    const parsed = parseProductHeader(header);
    expect(parsed).not.toBeNull();
    expect(parsed!.rawProductLabel).toBe(header.trim());
    expect(parsed!.parsedFamily).toBe(family);
    expect(parsed!.parsedSize).toBe(size);
    expect(parsed!.unitPrice).toBe(price);
  });

  it('returns null when no ₹ price is present', () => {
    expect(parseProductHeader('Remarks')).toBeNull();
    expect(parseProductHeader('')).toBeNull();
  });
});

describe('payment mapping', () => {
  it.each([
    ['Recd GPay', 'PAID', 'UPI'],
    ['paid cash', 'PAID', 'CASH'],
    ['Cash', 'PAID', 'CASH'],
    ['UPI', 'PAID', 'UPI'],
    ['pending', 'PENDING', 'UNKNOWN'],
    ['Due next week', 'PENDING', 'UNKNOWN'],
    ['baaki 200', 'PENDING', 'UNKNOWN'],
    ['on credit', 'PENDING', 'UNKNOWN'],
    ['PhonePe', 'UNKNOWN', 'UPI'],
    ['', 'UNKNOWN', 'UNKNOWN'],
    [null, 'UNKNOWN', 'UNKNOWN'],
  ])('%p -> %s / %s', (raw, status, mode) => {
    expect(mapPaymentStatus(raw)).toBe(status);
    expect(mapPaymentMode(raw)).toBe(mode);
  });
});

describe('parseFileName', () => {
  it('reads market and date from "ERP <Market> <D-M-YYYY>.xlsx"', () => {
    expect(parseFileName('ERP Baner Market 7-9-2025.xlsx')).toEqual({
      marketName: 'Baner Market',
      marketDate: new Date(Date.UTC(2025, 8, 7)),
    });
    expect(parseFileName('random.xlsx')).toBeNull();
    expect(parseFileName('ERP X 31-2-2025.xlsx')).toBeNull();
  });
});

describe('payment mapping — not-collected notes (Part C cleanup)', () => {
  it.each([
    ["didn't collect", 'PENDING'],
    ['didn’t collect cash', 'PENDING'],
    ['DIDNT COLLECT', 'PENDING'],
    ['not collected', 'PENDING'],
    ['Ask her next week', 'PENDING'],
    ['to collect', 'PENDING'],
    ['cash to collect', 'PENDING'],
    ['baki', 'PENDING'],
    ['Baki 200', 'PENDING'],
    ['basket', 'UNKNOWN'],
    ['Recd GPay', 'PAID'],
  ])('%p -> %s', (raw, status) => {
    expect(mapPaymentStatus(raw)).toBe(status);
  });
});

describe('billing sheet rule', () => {
  it('finds sheets whose name starts with "hor" (case-insensitive)', () => {
    expect(
      findHorizontalSheet([{ name: 'Summary' }, { name: 'Horzontal' }])?.name,
    ).toBe('Horzontal');
    expect(findHorizontalSheet([{ name: 'HORIZONTAL ' }])?.name).toBe(
      'HORIZONTAL ',
    );
    expect(findHorizontalSheet([{ name: 'Hor sheet' }])?.name).toBe(
      'Hor sheet',
    );
  });

  it('skips a pre-order-only workbook instead of failing it', () => {
    expect(
      chooseBillingSheet([{ name: 'Pre-Order Form' }, { name: 'Sheet1' }]),
    ).toEqual({
      skip: 'skipped: pre-order form only, no billing sheet',
    });
    expect('sheet' in chooseBillingSheet([{ name: 'Horizontal' }])).toBe(true);
  });
});
