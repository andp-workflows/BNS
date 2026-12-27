/** Photos in public/products/, listed at build time (next.config.ts). `<slug>.jpg` first, then `<slug>-2.jpg`, `<slug>-3.jpg`. */
export function photosFor(files: readonly string[], slug: string): string[] {
  const at = (f: string) => {
    const base = f.replace(/\.(jpe?g|png|webp)$/i, "");
    if (base === f || !base.startsWith(slug)) return 0;
    const rest = base.slice(slug.length);
    return rest === "" ? 1 : /^-[2-9]$/.test(rest) ? Number(rest[1]) : 0;
  };
  return files.filter((f) => at(f)).sort((a, b) => at(a) - at(b)).map((f) => `/products/${f}`);
}
const files = (process.env.NEXT_PUBLIC_PRODUCT_PHOTOS ?? "").split("|").filter(Boolean);
export const photosOf = (slug: string) => photosFor(files, slug);
