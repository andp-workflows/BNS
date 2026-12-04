// Seeds the PROVISIONAL product master. Idempotent.
// Run: pnpm --filter api exec prisma db seed
//
// For each seed row:
//   1. a product with the same sku exists      → fill only its NULL fields (else untouched)
//   2. else one with the same normalizedKey     → ADOPT it: set the seed sku, keep its id, fill NULL fields
//   3. else                                      → create (PROVISIONAL, website off)
// Client-maintained data (price, active, website, approval, names, category,
// description, pack weight) is never overwritten.
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { assertNotLiveDb } from '../src/common/db-guard';
import { normalizeProductKey } from '../src/products/product-key';

export type SeedProduct = {
  sku: string;
  productName: string;
  variantOrSize: string;
  category: string;
  packWeightValue: number | null;
  packWeightUnit: 'G' | 'ML' | 'PCS' | null;
  sellingPrice: number;
  isActive: boolean;
  isWebsiteAvailable: boolean;
  approvalStatus: 'PROVISIONAL' | 'APPROVED';
};

export interface ExistingProduct {
  id: string;
  sku: string;
  normalizedKey: string;
  productName: string;
  variantOrSize: string;
  category: string | null;
  packWeightValue: unknown;
  packWeightUnit: string | null;
  sellingPrice: unknown;
  isActive: boolean;
  isWebsiteAvailable: boolean;
  approvalStatus: string;
}

export type SeedAction =
  | { kind: 'create'; data: Record<string, unknown> }
  | { kind: 'update' | 'adopt'; id: string; data: Record<string, unknown> }
  | { kind: 'untouched'; id: string };

export function loadSeedProducts(): SeedProduct[] {
  const file = path.join(__dirname, 'seed-data', 'products.provisional.json');
  return JSON.parse(fs.readFileSync(file, 'utf8')) as SeedProduct[];
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Pure decision for one seed row. */
export function planSeedAction(
  p: SeedProduct,
  bySku: Map<string, ExistingProduct>,
  byKey: Map<string, ExistingProduct>,
): SeedAction {
  const normalizedKey = normalizeProductKey(p.productName, p.variantOrSize);
  const base = {
    sku: p.sku,
    productName: p.productName,
    variantOrSize: p.variantOrSize,
    normalizedKey,
    category: p.category,
    packWeightValue: p.packWeightValue,
    packWeightUnit: p.packWeightUnit,
    sellingPrice: p.sellingPrice,
    isActive: p.isActive,
    isWebsiteAvailable: p.isWebsiteAvailable,
    approvalStatus: p.approvalStatus,
  };

  const same = bySku.get(p.sku);
  if (same) {
    const data = fillNulls(same, p);
    return Object.keys(data).length
      ? { kind: 'update', id: same.id, data }
      : { kind: 'untouched', id: same.id };
  }

  const existing = byKey.get(normalizedKey);
  if (existing) {
    // Adopt: link the seed SKU to the existing product (keeps its id) and fill
    // only empty fields. Client-maintained data is never overwritten.
    return {
      kind: 'adopt',
      id: existing.id,
      data: { sku: p.sku, ...fillNulls(existing, p) },
    };
  }

  return { kind: 'create', data: base };
}

/**
 * Existing products: fill only fields that are NULL. Never overwrite sellingPrice,
 * isActive, isWebsiteAvailable, approvalStatus, productName, variantOrSize,
 * category, description or a pack weight that is already set.
 */
function fillNulls(existing: ExistingProduct, p: SeedProduct) {
  const data: Record<string, unknown> = {};
  if (existing.category === null && p.category) data.category = p.category;
  if (
    num(existing.packWeightValue) === null &&
    existing.packWeightUnit === null &&
    p.packWeightValue !== null &&
    p.packWeightUnit !== null
  ) {
    data.packWeightValue = p.packWeightValue;
    data.packWeightUnit = p.packWeightUnit;
  }
  return data;
}

export async function seedProducts(prisma: PrismaClient) {
  const counts = { created: 0, updated: 0, adopted: 0, untouched: 0 };
  for (const p of loadSeedProducts()) {
    const all =
      (await prisma.product.findMany()) as unknown as ExistingProduct[];
    const bySku = new Map(all.map((x) => [x.sku, x]));
    const byKey = new Map(all.map((x) => [x.normalizedKey, x]));
    const action = planSeedAction(p, bySku, byKey);
    if (action.kind === 'create') {
      await prisma.product.create({ data: action.data as never });
      counts.created++;
    } else if (action.kind === 'untouched') {
      counts.untouched++;
    } else {
      await prisma.product.update({
        where: { id: action.id },
        data: action.data as never,
      });
      counts[action.kind === 'adopt' ? 'adopted' : 'updated']++;
    }
  }
  return counts;
}

async function main() {
  assertNotLiveDb('seed');
  const prisma = new PrismaClient();
  try {
    const c = await seedProducts(prisma);
    console.log(
      `Seeded ${loadSeedProducts().length} products: created ${c.created}, updated ${c.updated}, adopted ${c.adopted}, untouched ${c.untouched}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
