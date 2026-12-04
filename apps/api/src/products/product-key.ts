export function normalizeProductKey(
  productName: string,
  variantOrSize: string,
): string {
  const name = productName.trim().replace(/\s+/g, ' ').toLowerCase();
  const variant = variantOrSize.replace(/\s+/g, '').toLowerCase();
  return `${name}|${variant}`;
}
