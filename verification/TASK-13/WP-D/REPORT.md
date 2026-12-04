# TASK-13 WP-D — Settings, opening-stock import, user guide

Branch `task/13d-settings-import` from `in-progress` (862f98a, WP-A to WP-C merged). Synthetic data, disposable databases (dropped).
**The one migration of TASK-13:** `20261121000000_app_settings` (table `app_settings`: key, value JSON, updatedById, updatedAt). Not applied to `bhini_naturals`.
Coverage closed: R76 (Settings), R23 code (opening-stock import; the data is Amrita's count), R92 (user guide), R70 threshold setting.

## Acceptance

| ID | Status | Evidence (`task13d.e2e.spec.ts`, api-log.md, screenshots) |
| --- | --- | --- |
| D1 | PASS | Staff `PATCH /settings` 403; Owner 200 with audit `settings.update` (before/after of the changed keys); Staff `GET /settings` 200; bad GSTIN 400 |
| D2 | PASS | invoice PDF prints the Settings values (name, address, phone, email, GSTIN); with Settings cleared and `BUSINESS_*` set it prints the env values (name back to "Bhini Naturals"); with both empty the lines are omitted |
| D3 | PASS | dry run of 12 rows: 4 OK, 1 WARNING (past expiry), 7 ERROR — unknown SKU, inactive product, bad date, quantity 0, batch of another product, batch already exists, repeated in the file; nothing written |
| D4 | PASS | confirm: 5 batches (owner = importing Owner, planned = quantity), 5 IN movements "Opening stock import test-opening.csv <date>", stock 12 / 8 / 20 / 3.5 / 2, audit `stock.opening_import` (imported 5); re-run imports 0 and the 5 rows read "already exists"; Staff import and template 403, Owner template 200 |
| D5 | PASS | `migrate deploy` of all 24 migrations on a fresh DB → "Database schema is up to date!"; `prisma migrate diff` DB vs schema → "No difference detected" |
| D6 | PASS | TASK05 e2e 5/5, TASK09 e2e 7/7 (business lines from env still work) |
| D7 | PASS | low-stock setting 10 → 4 changes the Stock Attention low list (3 batches → 1) |
| D-S1 | PASS | 01 Settings saved from the page (name, address, GSTIN, low-stock 6); Settings link in the Owner menu |
| D-S2 | PASS | 02/03 import page: dry run "2 OK · 1 warnings · 2 errors", confirm → 3 imported (API shows the 3 batches) |
| D-S3 | PASS | 04 Stock page "low (≤ 6)" from Settings; Owner "Import opening stock" link |
| D-S4 | PASS | 05/06 Settings and import at 390×844: 0 px overflow, no control cut off |
| D-S5 | PASS | Staff: /settings "Owner only.", no Settings link, no import link |
| R | PASS | unit 222/222; API tsc 0, lint 0; web tsc 0, web lint 1 old warning (orders page, fixed in WP-E) |

## Changes

- Prisma `AppSetting` + migration; `settings/settings.ts` (keys, effective values: stored → `BUSINESS_*` env → default; threshold default 10, D48).
- `GET /settings` (any signed-in user), `PATCH /settings` (Owner, validated, audited); settings also list payment modes, roles and product categories in use.
- Invoice PDF reads Settings first, then env (D28 can now be entered without a redeploy).
- Stock Attention report and the Stock page use the low-stock setting.
- Opening stock: `GET /inventory/opening-stock/template`, `POST /inventory/opening-stock/import` (dry run / confirm, Owner only); web page Stock → Import opening stock. `Bhini_Finished_Goods_Raw_Stock_Observations.csv` is not imported (D50).
- Web: Settings page (Owner), Settings link in the Owner menu (sidebar and the mobile header menu).
- Docs: `docs/USER_GUIDE.md` (Owner and Staff parts), RUNBOOK (first-deploy steps 6–7, `BUSINESS_*` now a fallback), DECISIONS_PENDING D28 updated, D48, D50.

## Notes / deviations (reported)

- `updatedById` is a plain column (no foreign key) so the User model is not touched.
- The mobile menu lives in `components/layout/Header.tsx` (not in the allowed list); the Settings link was added there too so phones match the sidebar.
- `apps/web/src/app/reports/page.tsx` (WP-C file) changed here: the mount effect now opens a `?report=` deep link itself (it could otherwise load the first report over it) and calls the loaders through a ref, which also removes a new react-hooks warning introduced in WP-C.
- The CSV is sent as text in a JSON body (limit 500 000 characters, about 10 000 rows); no file-upload middleware was added.
- Past expiry dates are a warning, not an error: such a batch imports and shows as expired.
