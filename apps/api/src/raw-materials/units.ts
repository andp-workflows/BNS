import { RawMaterialUnit } from '@prisma/client';

export const UNIT_LABEL: Record<RawMaterialUnit, string> = {
  KG: 'kg',
  G: 'g',
  L: 'L',
  ML: 'ml',
  PCS: 'pcs',
};

/** Size in the smallest unit of its kind (g, ml, piece). */
const SCALE: Record<RawMaterialUnit, [kind: string, factor: number]> = {
  KG: ['weight', 1000],
  G: ['weight', 1],
  L: ['volume', 1000],
  ML: ['volume', 1],
  PCS: ['count', 1],
};

const WORDS: Record<string, RawMaterialUnit> = {
  kg: 'KG',
  kgs: 'KG',
  kilo: 'KG',
  kilos: 'KG',
  kilogram: 'KG',
  kilograms: 'KG',
  g: 'G',
  gm: 'G',
  gms: 'G',
  gr: 'G',
  gram: 'G',
  grams: 'G',
  l: 'L',
  lt: 'L',
  ltr: 'L',
  ltrs: 'L',
  litre: 'L',
  litres: 'L',
  liter: 'L',
  liters: 'L',
  ml: 'ML',
  mls: 'ML',
  millilitre: 'ML',
  millilitres: 'ML',
  pc: 'PCS',
  pcs: 'PCS',
  piece: 'PCS',
  pieces: 'PCS',
  no: 'PCS',
  nos: 'PCS',
};

/** The unit typed on a batch ("Kg", "ltr", "grams") as one of ours; null when it is not one. */
export function parseUnit(text: string | null | undefined) {
  return (
    WORDS[(text ?? '').trim().toLowerCase().replace(/\.$/, '')] ??
    (null as RawMaterialUnit | null)
  );
}

/** `quantity` in another unit, or null when they cannot be converted (kg ↔ L). */
export function convertUnit(
  quantity: number,
  from: RawMaterialUnit,
  to: RawMaterialUnit,
): number | null {
  const [a, fa] = SCALE[from];
  const [b, fb] = SCALE[to];
  return a === b ? (quantity * fa) / fb : null;
}

/** Sums of 2-decimal quantities in g/ml need 5 decimals in kg/L; this also drops float noise. */
export const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

export const materialKey = (name: string) =>
  name.trim().replace(/\s+/g, ' ').toLowerCase();
