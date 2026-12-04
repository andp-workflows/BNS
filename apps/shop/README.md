# Bhini Naturals shop (TASK-17)

The customer website. A separate Next.js app on port 5100 (D65). OPS (`apps/api`, `apps/web`) is unchanged.

- **The browser talks only to this app.** Route handlers in `src/app/api` (the bridge) call the OPS API on the server side. No OPS token, address or account reaches the browser.
- **Every number comes from OPS:** products, prices, stock, best-before dates, orders. The bag holds product ids and quantities only. Content OPS does not have is in `content/shop.config.ts`.
- **Customers only (TASK-21, D86):** no staff pages and no billing here. Staff sell at markets in OPS → Farmers Market; old `/staff` links redirect to the OPS sign-in (`SHOP_OPS_WEB_URL`), or home.
- **Colours** are the `@bhini/ui` palette only; `pnpm --filter shop lint` fails on any other.

| Where | What |
|---|---|
| `src/lib/rules.ts`, `catalogue.ts`, `format.ts` | Pure rules (validation, grouping, filters), used by the browser and the bridge |
| `src/lib/server/ops.ts` | OPS client: service account, refresh, one retry on 401, typed errors |
| `src/lib/server/checkout.ts`, `pay.ts` | Checkout and tracking, payment providers |
| `src/components` | Screens, following `docs/design/shop/DESIGN_SPEC.md` |
| `test/` | Unit tests: `pnpm --filter shop test` (Node's own runner, no extra packages) |
| `e2e/` | End-to-end, parity and rehearsal scripts; need a Playwright outside the repo (`SHOP_PW_DIR`) |

Sizes: OPS stores each size as a product; products with the same name in the same shop category become one shop product with a size selector (D71). Products with a price of 0 are not sold.

Settings: `.env.example`. Deployment: `docs/RUNBOOK.md` §14. Demo: `docs/DEMO.md`.
