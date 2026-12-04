import { Prisma, PrismaClient } from '@prisma/client';

type Db = Prisma.TransactionClient | PrismaClient;

/**
 * TASK-13 WP-D (BRD 10.15): Owner-editable settings stored in app_settings,
 * one row per key. Business details fall back to the BUSINESS_* env values so
 * existing setups keep working; the low-stock threshold defaults to 10 (D48).
 */
export const SETTING_KEYS = {
  businessName: 'business.name',
  businessAddress: 'business.address',
  businessPhone: 'business.phone',
  businessEmail: 'business.email',
  businessGstin: 'business.gstin',
  lowStockThreshold: 'stock.lowThreshold',
} as const;
export type SettingField = keyof typeof SETTING_KEYS;

export const DEFAULT_LOW_STOCK_THRESHOLD = 10;

const ENV_FALLBACK: Partial<Record<SettingField, string>> = {
  businessAddress: 'BUSINESS_ADDRESS',
  businessPhone: 'BUSINESS_PHONE',
  businessEmail: 'BUSINESS_EMAIL',
  businessGstin: 'BUSINESS_GSTIN',
};

export interface Settings {
  businessName: string | null;
  businessAddress: string | null;
  businessPhone: string | null;
  businessEmail: string | null;
  businessGstin: string | null;
  lowStockThreshold: number;
}

/** Stored values only (null when not set). */
export async function storedSettings(db: Db) {
  const rows = await db.appSetting.findMany();
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const out: Partial<Record<SettingField, unknown>> = {};
  for (const [field, key] of Object.entries(SETTING_KEYS) as [
    SettingField,
    string,
  ][])
    out[field] = byKey.has(key) ? byKey.get(key) : null;
  return out;
}

/** Effective settings: stored value, else env fallback, else default. */
export async function readSettings(db: Db): Promise<Settings> {
  const stored = await storedSettings(db);
  const text = (field: SettingField) => {
    const v = stored[field];
    if (typeof v === 'string' && v.trim()) return v.trim();
    const env = ENV_FALLBACK[field];
    const e = env ? process.env[env]?.trim() : undefined;
    return e ? e : null;
  };
  const t = stored.lowStockThreshold;
  return {
    businessName: text('businessName'),
    businessAddress: text('businessAddress'),
    businessPhone: text('businessPhone'),
    businessEmail: text('businessEmail'),
    businessGstin: text('businessGstin'),
    lowStockThreshold:
      typeof t === 'number' && Number.isFinite(t) && t >= 0
        ? t
        : DEFAULT_LOW_STOCK_THRESHOLD,
  };
}
