import { BadRequestException } from '@nestjs/common';

import { normalizeProductKey } from '../product-key';
import { applyProductRules } from './products.service';

const base = {
  isActive: true,
  isWebsiteAvailable: false,
  approvalStatus: 'PROVISIONAL' as const,
  packWeightValue: 25,
  packWeightUnit: 'G' as const,
};

describe('product master rules', () => {
  it('normalizes name and variant', () => {
    expect(normalizeProductKey('  Test   Oil ', '25 G')).toBe('test oil|25g');
    expect(normalizeProductKey('test oil', '25g')).toBe(
      normalizeProductKey('Test Oil', '25 G'),
    );
  });

  it('website requires active AND approved', () => {
    expect(() =>
      applyProductRules({ ...base, isWebsiteAvailable: true }, {}),
    ).toThrow(BadRequestException);
    expect(() =>
      applyProductRules(
        {
          ...base,
          approvalStatus: 'APPROVED',
          isActive: false,
          isWebsiteAvailable: true,
        },
        { isWebsiteAvailable: true },
      ),
    ).toThrow(BadRequestException);
    expect(
      applyProductRules(
        { ...base, approvalStatus: 'APPROVED', isWebsiteAvailable: true },
        {},
      ).isWebsiteAvailable,
    ).toBe(true);
  });

  it('deactivating forces website off', () => {
    const next = applyProductRules(
      {
        ...base,
        approvalStatus: 'APPROVED',
        isActive: false,
        isWebsiteAvailable: true,
      },
      { isActive: false },
    );
    expect(next.isWebsiteAvailable).toBe(false);
  });

  it('pack weight value and unit come together', () => {
    expect(() =>
      applyProductRules({ ...base, packWeightUnit: null }, {}),
    ).toThrow(BadRequestException);
    expect(() =>
      applyProductRules({ ...base, packWeightValue: null }, {}),
    ).toThrow(BadRequestException);
    expect(
      applyProductRules(
        { ...base, packWeightValue: null, packWeightUnit: null },
        {},
      ).packWeightUnit,
    ).toBeNull();
  });
});
