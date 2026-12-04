import { BadRequestException } from '@nestjs/common';
import { PackUnit } from '@prisma/client';

/** Pure packing math and validation. No DB access. */

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function unpackedOf(bulk: {
  manufacturedQuantity: unknown;
  packedQuantity: unknown;
  wastedQuantity: unknown;
}): number {
  return round2(
    Number(bulk.manufacturedQuantity) -
      Number(bulk.packedQuantity) -
      Number(bulk.wastedQuantity),
  );
}

export function formatQty(value: number, unit: string): string {
  const u = String(unit).toLowerCase();
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return `${text} ${u === 'pcs' ? 'pcs' : u}`;
}

export interface PackProduct {
  id: string;
  sku: string;
  productName: string;
  variantOrSize: string;
  isActive: boolean;
  packWeightValue: unknown;
  packWeightUnit: PackUnit | null;
}

export interface PackLineInput {
  productId: string;
  units: number;
}

export interface PlannedLine {
  product: PackProduct;
  units: number;
  packWeightValue: number;
  bulkConsumed: number;
}

const label = (p: PackProduct) =>
  `"${p.productName} ${p.variantOrSize}" (${p.sku})`;

/** Lowercase, trim, collapse spaces: "Hair  Oil " == "hair oil". */
export const formulationKey = (name: string) =>
  name.trim().replace(/\s+/g, ' ').toLowerCase();

/** A product belongs to a bulk batch only if its name equals the formulation name. */
export function belongsToFormulation(
  productName: string,
  formulationName: string,
) {
  return formulationKey(productName) === formulationKey(formulationName);
}

/**
 * Validates a packing request and returns per-line consumption plus the run total.
 * Throws 400 naming the offending product (wrong unit, no pack weight, inactive,
 * or — when formulationName is given — a product of another formulation).
 */
export function planPackingRun(
  bulkUnit: PackUnit,
  lines: PackLineInput[],
  products: Map<string, PackProduct>,
  formulationName?: string,
): { lines: PlannedLine[]; total: number } {
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 10) {
    throw new BadRequestException('A packing run needs 1 to 10 lines');
  }

  const seen = new Set<string>();
  const planned: PlannedLine[] = [];

  for (const line of lines) {
    if (seen.has(line.productId)) {
      throw new BadRequestException(
        'Each product may appear only once per packing run',
      );
    }
    seen.add(line.productId);

    if (!Number.isInteger(line.units) || line.units < 1) {
      throw new BadRequestException(
        'units must be a whole number of 1 or more',
      );
    }

    const product = products.get(line.productId);
    if (!product) {
      throw new BadRequestException(`Product ${line.productId} not found`);
    }
    if (!product.isActive) {
      throw new BadRequestException(`Product ${label(product)} is inactive`);
    }
    const weight = Number(product.packWeightValue ?? 0);
    if (!product.packWeightUnit || !(weight > 0)) {
      throw new BadRequestException(
        `Product ${label(product)} has no pack weight`,
      );
    }
    if (product.packWeightUnit !== bulkUnit) {
      throw new BadRequestException(
        `Product ${label(product)} is packed in ${product.packWeightUnit}, but this bulk batch is in ${bulkUnit}`,
      );
    }
    if (
      formulationName !== undefined &&
      !belongsToFormulation(product.productName, formulationName)
    ) {
      throw new BadRequestException(
        `${product.productName} ${product.variantOrSize} does not belong to formulation ${formulationName}`,
      );
    }

    planned.push({
      product,
      units: line.units,
      packWeightValue: weight,
      bulkConsumed: round2(line.units * weight),
    });
  }

  const total = round2(planned.reduce((s, l) => s + l.bulkConsumed, 0));
  return { lines: planned, total };
}

export function capacityMessage(unpacked: number, total: number, unit: string) {
  return `Only ${formatQty(unpacked, unit)} unpacked; this run needs ${formatQty(total, unit)}`;
}
