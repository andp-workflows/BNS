import {
  ExistingProduct,
  SeedProduct,
  planSeedAction,
} from '../../prisma/seed';

const seed = (over: Partial<SeedProduct> = {}): SeedProduct => ({
  sku: 'BN-FBC-ABHY-0045G',
  productName: 'Abhyanga Oil',
  variantOrSize: '45 g',
  category: 'Face & Body Care',
  packWeightValue: 45,
  packWeightUnit: 'G',
  sellingPrice: 140,
  isActive: true,
  isWebsiteAvailable: false,
  approvalStatus: 'PROVISIONAL',
  ...over,
});

const existing = (over: Partial<ExistingProduct> = {}): ExistingProduct => ({
  id: 'p-1',
  sku: 'LEGACY-ABCDEF12',
  normalizedKey: 'abhyanga oil|45g',
  productName: 'Abhyanga Oil',
  variantOrSize: '45g',
  category: null,
  packWeightValue: null,
  packWeightUnit: null,
  sellingPrice: '150.00',
  isActive: true,
  isWebsiteAvailable: false,
  approvalStatus: 'PROVISIONAL',
  ...over,
});

const maps = (rows: ExistingProduct[]) =>
  [
    new Map(rows.map((r) => [r.sku, r])),
    new Map(rows.map((r) => [r.normalizedKey, r])),
  ] as const;

/** Apply one plan to an in-memory copy, like seedProducts() does to the DB. */
function apply(rows: ExistingProduct[], p: SeedProduct) {
  const [bySku, byKey] = maps(rows);
  const action = planSeedAction(p, bySku, byKey);
  if (action.kind === 'update' || action.kind === 'adopt') {
    const target = rows.find((r) => r.id === action.id)!;
    Object.assign(target, action.data);
  }
  return action.kind;
}

describe('seed plan', () => {
  it('creates new products PROVISIONAL with website off', () => {
    const [bySku, byKey] = maps([]);
    const a = planSeedAction(seed(), bySku, byKey);
    expect(a).toMatchObject({
      kind: 'create',
      data: { approvalStatus: 'PROVISIONAL', isWebsiteAvailable: false },
    });
  });

  it('adopts by normalized name: keeps id, sets the seed sku, fills only NULL fields', () => {
    const [bySku, byKey] = maps([existing()]);
    const a = planSeedAction(seed(), bySku, byKey);
    expect(a).toEqual({
      kind: 'adopt',
      id: 'p-1',
      data: {
        sku: 'BN-FBC-ABHY-0045G',
        category: 'Face & Body Care',
        packWeightValue: 45,
        packWeightUnit: 'G',
      },
    });
  });

  it('never overwrites client data: price/active/website/approval/names survive two seed runs', () => {
    const client = existing({
      sku: 'BN-FBC-ABHY-0045G',
      productName: 'Abhyanga Body Oil',
      variantOrSize: '45 G',
      category: 'Oils',
      packWeightValue: '45.00',
      packWeightUnit: 'G',
      sellingPrice: '175.00',
      isActive: false,
      isWebsiteAvailable: true,
      approvalStatus: 'APPROVED',
    });
    const snapshot = { ...client };
    const rows = [client];
    expect(apply(rows, seed())).toBe('untouched');
    expect(apply(rows, seed())).toBe('untouched');
    expect(rows[0]).toEqual(snapshot);
  });

  it('fills a NULL category by sku without touching anything else', () => {
    const rows = [
      existing({
        sku: 'BN-FBC-ABHY-0045G',
        sellingPrice: '175.00',
        isActive: false,
      }),
    ];
    expect(apply(rows, seed())).toBe('update');
    expect(rows[0]).toMatchObject({
      category: 'Face & Body Care',
      sellingPrice: '175.00',
      isActive: false,
    });
    expect(apply(rows, seed())).toBe('untouched');
  });
});
