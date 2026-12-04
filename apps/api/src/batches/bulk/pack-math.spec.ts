import { BadRequestException } from '@nestjs/common';

import {
  PackProduct,
  belongsToFormulation,
  capacityMessage,
  planPackingRun,
  unpackedOf,
} from './pack-math';

const product = (
  id: string,
  weight: number | null,
  unit: 'G' | 'ML' | 'PCS' | null = 'G',
  isActive = true,
): PackProduct => ({
  id,
  sku: `SKU-${id}`,
  productName: 'Test Oil',
  variantOrSize: `${weight ?? '-'}g`,
  isActive,
  packWeightValue: weight,
  packWeightUnit: unit,
});

const catalog = new Map<string, PackProduct>([
  ['p25', product('p25', 25)],
  ['p50', product('p50', 50)],
  ['p100', product('p100', 100)],
  ['mist', product('mist', 100, 'ML')],
  ['noweight', product('noweight', null, null)],
  ['inactive', product('inactive', 25, 'G', false)],
]);

describe('pack math', () => {
  it('derives unpacked = manufactured - packed - wasted', () => {
    expect(
      unpackedOf({
        manufacturedQuantity: '10000.00',
        packedQuantity: '5000',
        wastedQuantity: 500,
      }),
    ).toBe(4500);
  });

  it('totals units x pack weight across lines (40x25 + 40x50 + 20x100 = 5000)', () => {
    const plan = planPackingRun(
      'G',
      [
        { productId: 'p25', units: 40 },
        { productId: 'p50', units: 40 },
        { productId: 'p100', units: 20 },
      ],
      catalog,
    );
    expect(plan.total).toBe(5000);
    expect(plan.lines.map((l) => l.bulkConsumed)).toEqual([1000, 2000, 2000]);
  });

  it('handles decimal pack weights without float drift', () => {
    const plan = planPackingRun(
      'G',
      [{ productId: 'x', units: 3 }],
      new Map([['x', product('x', 33.33)]]),
    );
    expect(plan.total).toBe(99.99);
  });

  it.each([
    ['no lines', []],
    [
      'more than 10 lines',
      Array.from({ length: 11 }, () => ({ productId: 'p25', units: 1 })),
    ],
    [
      'duplicate product',
      [
        { productId: 'p25', units: 1 },
        { productId: 'p25', units: 2 },
      ],
    ],
    ['fractional units', [{ productId: 'p25', units: 2.5 }]],
    ['zero units', [{ productId: 'p25', units: 0 }]],
    ['ML product into G bulk', [{ productId: 'mist', units: 1 }]],
    ['product without pack weight', [{ productId: 'noweight', units: 1 }]],
    ['inactive product', [{ productId: 'inactive', units: 1 }]],
  ])('rejects %s', (_label, lines) => {
    expect(() => planPackingRun('G', lines, catalog)).toThrow(
      BadRequestException,
    );
  });

  it('names the offending product in the error', () => {
    expect(() =>
      planPackingRun('G', [{ productId: 'mist', units: 1 }], catalog),
    ).toThrow(/SKU-mist/);
  });

  it('formats the capacity message with the unit', () => {
    expect(capacityMessage(3000, 3100, 'G')).toBe(
      'Only 3000 g unpacked; this run needs 3100 g',
    );
  });
});

describe('formulation guard', () => {
  it('matches names ignoring case and extra spaces', () => {
    expect(belongsToFormulation('  test   OIL ', 'Test Oil')).toBe(true);
    expect(belongsToFormulation('Test Mist', 'Test Oil')).toBe(false);
  });

  it('refuses a same-unit product of another formulation', () => {
    const mistG = new Map<string, PackProduct>([
      [
        'mistg',
        {
          ...product('mistg', 100),
          productName: 'Test Mist',
          variantOrSize: '100g',
        },
      ],
    ]);
    expect(() =>
      planPackingRun(
        'G',
        [{ productId: 'mistg', units: 1 }],
        mistG,
        'Test Oil',
      ),
    ).toThrow('Test Mist 100g does not belong to formulation Test Oil');
    expect(
      planPackingRun('G', [{ productId: 'p25', units: 4 }], catalog, 'test oil')
        .total,
    ).toBe(100);
  });
});
