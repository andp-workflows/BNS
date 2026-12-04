# Bhini design system

The single UI system for the OPS app, the shop, market billing and prints (TASK-15).

- **Code:** `packages/ui` (`@bhini/ui`). Tokens are in `theme.css` (Tailwind v4 `@theme`) and `src/tokens.ts`. Components are exported from `src/index.ts`.
- **Live gallery:** `/_ui` in the web app (Owner only). It shows every component in every state at phone (≤ 600 px), tablet (601–1024 px) and desktop (≥ 1025 px). In a production build it appears only when `NEXT_PUBLIC_UI_GALLERY=true`.
- **Reference canvas:** `reference/` is a frozen copy of the approved design reference. `reference/README.md` explains it, `reference/design-tokens.json` holds the tokens, and `reference/screens/*.dc.html` holds the screens. The "Viewing as" switch in the canvas is a design aid only and must never ship.
- **Contrast check:** `pnpm --filter @bhini/ui contrast` checks every allowed text/background pair against WCAG AA and fails the build if a pair drops below the minimum.

## Rules

- Colours come only from the palette: sand, leaf, paper, white, ink, grey, line. After WP-15C, `palette-lock.css` removes Tailwind's default colours.
- Errors are shown in ink on sand-100 with a sand-700 left border, an icon and the word "Error:". There is no red.
- Text on a tint uses the deep shade (sand-700 / leaf-700) or ink, never the 500 shade.
- Never pair white with sand-500 or leaf-500, sand-500 with paper, or grey-600 with sand-100 (`forbiddenTextPairs`).
- Touch targets are at least 44 px. Patterns are hidden in print and when the user prefers reduced motion.
