/** Primitive-only string conversion (objects become ""). */
export function asString(raw: unknown): string {
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'number' || typeof raw === 'bigint') return String(raw);
  return '';
}

/**
 * Shared phone rule (also mirrored in the 2026111600000_customers_phase_a backfill SQL).
 * - strip non-digits
 * - 12 digits starting "91" -> last 10; 11 digits starting "0" -> last 10
 * - valid only if 10 digits starting 6-9, otherwise null (raw text is kept by callers)
 */
export function normalizePhone(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  let digits = asString(raw).replace(/\D/g, '');

  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(-10);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(-10);
  }

  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** Display value stored in Customer.phone: trimmed raw text, or null when empty. */
export function displayPhone(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const text = asString(raw).trim();
  return text ? text : null;
}
