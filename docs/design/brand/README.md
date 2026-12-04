# Bhini Naturals logo (TASK-19)

- `bhini-logo-provided.png`: **the official logo** (black on transparent, 187 × 77 px), supplied for TASK-19. It's the source of truth. (`bhini-logo-original.png` is the older 204 px file used by TASK-15.)
- `logo-full.svg` (mark + "bhini NATURALS", `currentColor`), `logo-full-white.svg`, `logo-mark.svg` (the leaf-topped "h" only): traced from the official PNG.
- How: 16× smooth upscale in Chrome, brightness turned into transparency, the "NATURALS" band given 1.8× contrast so its thin letters survive, then potrace (threshold 115) and rounding. `logo-trace-compare-4x.png` shows the original and the trace side by side at 4×; overlap 0.81.
- Colour rule: ink (#1F1D1A) on light backgrounds, white on dark ones. Never another colour.
- In code: `BhiniLogo` (`variant="full" | "mark"`), `BhiniMark` and `Logo` in `packages/ui/src/brand.tsx`; path data in `packages/ui/src/brand-logo.ts`. The shop imports `@bhini/ui/brand`. The API keeps a copy for the invoice PDF and print sheets (`apps/api/src/common/brand-logo.ts`); a unit test fails if the two differ.
- Icons: shop = ink mark on paper; OPS = white mark on leaf-700; both with a maskable version. The shop's share image (`og.png`) is the white logo on leaf-700. Made by `t19-icons.mjs` in the verification tools.

## Limits (D81)
- The source is small, so at very large sizes the edges are slightly irregular and "NATURALS" is a little bolder than the original.
- **To replace the trace:** drop the original vector (AI / EPS / SVG / PDF, or a PNG of 1000 px or more) here, regenerate the three SVGs and `brand-logo.ts`, copy it to the API, and rerun the icon script.
