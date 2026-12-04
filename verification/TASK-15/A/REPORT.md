# TASK-15 · WP-15A — Design system package (`@bhini/ui`)

Branch: `task/15a-design-system` from `in-progress` @ `f30e275`. Synthetic data only (disposable DB `bhini_t13_verify`, reset before each run).

## What was built

| Item | Where |
|---|---|
| Shared package `@bhini/ui` (workspace) | `packages/ui` |
| Tokens (Tailwind v4 `@theme`), base styles, patterns, print, reduced motion, touch input size | `packages/ui/theme.css` |
| Palette lock (`--color-*: initial`), **not imported yet** | `packages/ui/palette-lock.css` |
| Token map, allowed text pairs, forbidden pairs | `packages/ui/src/tokens.ts` |
| Contrast check script | `packages/ui/scripts/check-contrast.mjs` |
| Components: brand, layout (AppShell, Page, Card, Sheet, Dialog, Tabs, SegmentedControl, ActionBar…), actions, inputs, display (StatusPill, StatTile, DataTable table→cards, Banner, Toast…), commerce (ProductCard, BagBar…) | `packages/ui/src/*.tsx` |
| `BillingPad` (sell → pay → UPI / later → done) with an adapter interface; it is not wired into OPS yet (WP-15D) | `packages/ui/src/billing/BillingPad.tsx` |
| Web wiring: `transpilePackages`, theme import + `@source`, Geist + Bricolage fonts, `ToastProvider`, PWA manifest and icons | `apps/web/next.config.ts`, `globals.css`, `layout.tsx`, `public/` |
| Owner-only gallery `/_ui` (production only when `NEXT_PUBLIC_UI_GALLERY=true`) | `apps/web/src/app/%5Fui/page.tsx` |
| Design reference copy + README | `docs/design/` |

The existing pages are unchanged in behaviour. The old Tailwind colour classes still render, because the palette lock waits for WP-15C.

## Acceptance

| ID | Check | Result | Evidence |
|---|---|---|---|
| A-S390 | Gallery at 390 px: axe serious/critical 0, no horizontal overflow | PASS | `gallery-390.png`, `axe-results.json` |
| A-S834 | Gallery at 834 px: same | PASS | `gallery-834.png` |
| A-S1440 | Gallery at 1440 px: same | PASS | `gallery-1440.png` |
| A-KB | Keyboard: Tab reaches 57/57 interactive elements (a radio group counts as one stop); Enter opens the sheet and Esc closes it; Space toggles the switch; Enter/Esc work on the dialog | PASS | run log |
| A-CON | Contrast: all 23 allowed pairs ≥ 4.5:1; the 4 forbidden pairs are unused | PASS | `contrast.txt` |
| A-TS | `@bhini/ui` tsc + eslint; web `tsc --noEmit`, `eslint`, `next build` | PASS (all exit 0) | run log |
| A-API | No change under `apps/api`, `apps/web/src/lib/api.ts` or `auth.ts` | PASS | `git status` |

Visual fixes made during verification: the switch knob was outside its track (fixed with `left-0`, `shrink-0`, `inline-block`); the quantity stepper stretched to full width (fixed with `w-fit`, `self-start`); tile `aria-label`s caused axe `label-content-name-mismatch` (removed); `Page` now provides its own `@container`, because the old shell has no container ancestor.

## Mismatches against the TASK-15 prompt

1. **CRLF churn:** the prompt expected about 88 modified files with line-ending churn. The tree was clean (0 modified) at `f30e275`, so no normalisation was done.
2. **Workspace:** `pnpm-workspace.yaml` already lists `packages/*`, so no change was needed.
3. **`/_ui` route:** Next.js treats `_`-prefixed folders as private (not routable). The folder is named `%5Fui` so that the URL `/_ui` is served.
4. **Stock-lines lacks price and category:** `GET /farmer-market/market-days/:id/stock-lines` returns product, size, batch and counts, but no price or category (`apps/web/src/app/market-events/market-lines.ts:4-19`). In WP-15D the OPS `BillingAdapter` will also call the existing `GET /products` to get price and category. This is read-only, with no API change.
5. **Palette lock deferred:** resetting `--color-*` now would strip colour from every page that has not been restyled yet. `palette-lock.css` is ready and will be imported in WP-15C, once the colour-class grep is empty.

## Handoff checkpoint

- Next: WP-15B (OPS shell) on `task/15b-ops-shell` from `in-progress` once this WP is merged.
- WP-15B uses `AppShell` slots (sidebar ≥ 1025 px, rail 601–1024 px, bottom tabs ≤ 600 px).
- WP-15D uses `BillingPad` + an OPS adapter (stock-lines + `GET /products` + the existing walk-in endpoint).
- Verification scripts live outside the repo in `C:\temp\bhini-verify` (`verify15a.mjs`).
