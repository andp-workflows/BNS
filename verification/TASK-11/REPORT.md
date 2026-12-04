# TASK-11 Dashboard / Reports (BRD v1.2 §10.1, §10.12, §10.13 access) — verification report

Branch `task/11-dashboard-reports` from `origin/in-progress` (4eb93f4). Not pushed. `bhini_naturals` not touched.
Krishna's reports module and the existing endpoints are the base. No new tables, no second reporting system, no changes to calculations (dues, day-close, stock summary and activity summary reused as they are). All data synthetic.

## Results

| ID | Status | Evidence |
| --- | --- | --- |
| E1 access | PASS | Staff 403 on all 33 reports data/export routes; Staff 200 on print market-day / packing / day-close; Owner 200 on all 36 — api-log.md |
| E2 Staff pages | PASS | 12 Staff pages, 31 calls, all 200 (dashboard, products, batches + card, stock, stock movements, orders, customers, market events, payments + dues, invoices, packaging, dispatch) |
| E3 dashboard = sources | PASS | dues 1400; expired 1, expiring 30 days 2; dispatch 1/1/0/0; latest market sent 10, sold 4, gift 1, returned 0, 1 unaccounted line, pending 400; closed-with-unaccounted flag found |
| E4 new CSVs | PASS | special stock movements 1 row / qty 1 = view; employee activity 6 = view; market-day sheet 1 customer line + product total (ordered 4, sent 10) = orders and market stock |
| E5 BRD 10.12 exports | PASS | 15 items, each 200 text/csv |
| S1 Owner dashboard | PASS | 01-owner-dashboard.png — every on-screen figure checked against its API |
| S2 Staff home | PASS | 02-staff-home-no-rupees.png — no ₹, no Reports link |
| S3 Reports page | PASS | 03-reports-page-brd-items.png |
| S4 market-day CSV + prints | PASS | 04-market-day-sheet-csv-print-buttons.png |
| S5 mobile | PASS | 05-owner-dashboard-mobile.png (390x844, no horizontal overflow) |
| R1 TASK01–10 e2e | PASS | 9/9, 8/8, 19/19, 7/7, 5/5, 7/7, 9/9, 12/12, 7/7, 10/10 |
| R2 unit / tsc / lint | PASS | 218/218; full tsc 0; lint clean on changed files (1 old warning) |
| R3 api build / web build | PASS | exit 0 / exit 0 |

**Totals: 13 PASS, 0 FAIL.**

## BRD coverage

| BRD | Item | Where | Source (existing) |
| --- | --- | --- | --- |
| 10.1 | Pending dues ₹ + top customers + per market | Owner dashboard | `/payments/dues` |
| 10.1 | Stock total, expired, expiring in 30 days (links to /stock?expiry=) | Owner dashboard, Staff home | `/batches` (same rule as the Stock page) |
| 10.1 | Last 3 / next 3 market days, status, closed-with-unaccounted | Owner dashboard | `/farmer-market/market-days`, `/audit-logs` |
| 10.1 | Latest closed market: sent/sold/returned/gift/sample/damage, unaccounted, pending ₹ | Owner dashboard | `.../stock-lines`, `/payments/dues?marketDayId` |
| 10.1 | Dispatch counts per status | Owner dashboard, Staff home | `/dispatches` |
| 10.1 | Shortcuts (employee summary, reports, exports) | Owner dashboard | — |
| 10.12 | Products, stock, inventory movements, orders, payments, sales | Reports page | existing CSV + Excel |
| 10.12 | Pending payments | Reports page | `/payments/dues/export/csv` |
| 10.12 | Invoices | Reports page, Invoices page | `/reports/export/invoices/csv` |
| 10.12 | Website orders | Reports page | `/reports/export/orders/csv?source=WEBSITE` (+ Excel) |
| 10.12 | Gift / sample / damage / return | Reports page | **new** `/reports/export/special-stock-movements/csv` |
| 10.12 | Employee activity | Reports page, Employee summary | **new** `/reports/export/employee-activity/csv`; summary CSV |
| 10.12 | Market day sheet | Reports page, Market Events | **new** `/reports/export/market-day/:id/csv`; print sheet |
| 10.12 | Packing sheet, day-close | Reports page, Market Events | print sheets; `/reports/export/day-close/:id/csv` |
| 10.12 | Dispatch | Dispatch page | `/reports/export/dispatch/csv` |
| 10.13 | Owner: dashboard, reports & exports | `@Roles(ADMIN)` on the reports controller | prints re-opened to Staff |

## Gap table

| BRD line | Krishna file / function | Before | Change |
| --- | --- | --- | --- |
| 10.1 Owner dashboard | `web/src/app/page.tsx` | 4 counters (pending payments, products, stock, pending dispatch) + recent orders for everyone | Owner: dues ₹ with top 5 and per market, stock with expiry links, market days with flags, latest closed market, dispatch counts, shortcuts. Staff: next market, pending dispatch, stock; no ₹ |
| 10.13 access | `reports.controller.ts` | Every reports route open to Staff | Class-level Owner only; the 3 print sheets re-opened to Staff. Staff pages hide Owner-only export buttons; the Reports menu link shows for the Owner only |
| 10.12 exports | `reports.controller.ts`, `reports/page.tsx` | No CSV for pending payments, invoices or website orders on the Reports page; no CSV for special movements, employee activity rows or the market day sheet | All BRD items have view + CSV (Excel where it existed); 3 new CSVs; Market Day Sheet CSV on the Reports page; print buttons on the market day |

## Notes

- **TASK-10 change:** TASK-10 kept the no-parameter incentive-summary call open to Staff. D2 makes every reports data route Owner only, so that call is now 403 for Staff; TASK-10 E8/E9 were updated. No web page called it as Staff.
- **Stock page:** accepts `?expiry=expired|soon` (dashboard links); the filter itself is unchanged.
- **Staff exports:** the day-close CSV, orders export, invoices export and dispatch export buttons are hidden for Staff (the server returns 403 anyway). The Dues tab export (`/payments/dues/export/csv`) is not a reports route and stays as it was.
