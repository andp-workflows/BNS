import { loadSeedProducts } from '../../prisma/seed';
import { normalizeProductKey } from './product-key';

describe('Product master seed data', () => {
  const rows = loadSeedProducts();

  it('has 104 rows, 76 active', () => {
    expect(rows).toHaveLength(104);
    expect(rows.filter((r) => r.isActive)).toHaveLength(76);
  });

  it('sku is unique and well-formed', () => {
    expect(new Set(rows.map((r) => r.sku)).size).toBe(rows.length);
    rows.forEach((r) =>
      expect(r.sku).toMatch(/^BN-[A-Z]{3}-[A-Z]{4}-(\d{4}(G|ML)|1PC|STD)$/),
    );
  });

  it('normalized name+variant is unique', () => {
    const keys = rows.map((r) =>
      normalizeProductKey(r.productName, r.variantOrSize),
    );
    expect(new Set(keys).size).toBe(rows.length);
  });

  it('every row has required fields', () => {
    rows.forEach((r) => {
      expect(r.productName.trim()).not.toBe('');
      expect(r.variantOrSize.trim()).not.toBe('');
      expect(r.category.trim()).not.toBe('');
      expect(r.sellingPrice).toBeGreaterThanOrEqual(0);
    });
  });

  it('active rows have a price; nothing is on website; all provisional', () => {
    rows.forEach((r) => {
      if (r.isActive) expect(r.sellingPrice).toBeGreaterThan(0);
      expect(r.isWebsiteAvailable).toBe(false);
      expect(r.approvalStatus).toBe('PROVISIONAL');
    });
  });

  it('weight unit and value come together', () => {
    rows.forEach((r) => {
      if (r.packWeightUnit === 'G' || r.packWeightUnit === 'ML')
        expect(r.packWeightValue).toBeGreaterThan(0);
      if (r.packWeightUnit === null) expect(r.packWeightValue).toBeNull();
    });
  });
});
