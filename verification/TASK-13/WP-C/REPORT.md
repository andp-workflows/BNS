# TASK-13 WP-C — Dashboard and reports gaps

Branch `task/13c-dashboard-reports` from `in-progress` (d1795c3, WP-A and WP-B merged). Synthetic data, disposable databases (dropped). No schema change.
Coverage closed: R07, R08, R09 (dashboard activity, work summary, export shortcuts), R69 (daily summary), R70 (stock attention; threshold setting in WP-D), R71 (sales by product, customer history), R43 (all-sources orders), R04/R28 (extra carried on the dashboard).

## Acceptance

| ID | Status | Evidence (`task13c.e2e.spec.ts`, api-log.md, screenshots) |
| --- | --- | --- |
| C1 | PASS | Staff 403 on all 10 new routes (daily summary JSON/CSV/print, stock attention JSON/CSV, sales by product JSON/CSV, customer history JSON/CSV, all-sources CSV); Owner 200 on all; bad date → 400 |
| C2 | PASS | seeded day: created DIRECT 3 (₹400), WEBSITE 1 (₹100); packed 3 orders / 4 units; dispatched 1, delivered 0, cancelled 2; collected CASH orders 80 (50 then raised to 80) + market 350 (walk-in 300 + collection 50), UPI orders 100; market sold 5, pending created 200, pending now 150, gift 1, returned 2, unaccounted lines 1; out for orders 4; open dues now 270 = `/payments/dues`. 2020-01-01 → all zero. CSV and print view carry the same figures |
| C3 | PASS | stock attention: expired OLD, expiring within 30 days SOON, low (≤ 10) LOW, out of stock = the active product never stocked; threshold 10 (setting-driven list change is tested in WP-D) |
| C4 | PASS | sales by product (Test Oil): direct 2, website 1, market 5 (2 pending), gift 1, order value 300; the cancelled packed order is excluded; direct + website = packing sales of non-cancelled orders |
| C5 | PASS | customer history: due equals `/payments/dues` customer totals for every customer; C1 2 orders (cancelled left out), due 120; C2 market due 150, phone shown |
| C6 | PASS | all-sources CSV: DIRECT 3, WEBSITE 1, MARKET_PRE_ORDER 1 rows with Source, date, venue |
| C7 / C-S1 | PASS | 01 Owner dashboard: Today's activity Staff total 3 = API, Work summary this month Staff 3 = API, "No incentive value — formula not configured", Extra carried 3 = product-totals API, shortcuts Inventory CSV, Payments CSV, latest market sheet CSV, latest day-close CSV, Work summary CSV, Daily summary |
| C-S2 | PASS | 02 Staff home unchanged: no ₹, none of the new Owner cards |
| C-S3 | PASS | 03 `/reports?report=daily-summary` opens the Daily Business Summary; report cards for the four new reports present |
| C-S4 | PASS | 04 Owner dashboard at 390×844: 0 px overflow, no control cut off |
| C8 | PASS | TASK11 e2e 5/5 |

## Changes

- `reports/owner-reports.ts`: daily summary, stock attention, sales by product, customer history, all-sources orders; all read-only from existing records, IST days, dues from `payment/dues.ts`, packing units from the activity summary.
- Owner-only routes in `reports.controller.ts` (class-level rule): `GET /reports/daily-summary?date=` (+ CSV + print view), `/reports/stock-attention` (+ CSV), `/reports/sales-by-product` (+ CSV), `/reports/customer-history` (+ CSV), `/reports/export/orders-all-sources/csv`.
- Dashboard (Owner): Today's activity, Work summary this month (+ CSV), Extra carried on the latest closed market, more shortcuts (downloads use the signed-in session). Staff home unchanged.
- Reports page: five new report cards; date or date-range inputs; Print for the daily summary; `?report=` deep link.
- DECISIONS_PENDING D49.

## Notes / deviations (reported)

- **Daily money:** the payment history keeps only changed fields (an amount-only update carries no mode), so each payment's history is replayed in order to get its mode at every step. Found by C2 (first run counted ₹50 instead of ₹80). Exact; limitation recorded in D49 (payments with no history are not counted).
- **"Pending ₹ created"** = still pending now + later collections of those sales (each collection is audited with `received`).
- **Excel:** the new reports have CSV only (the prompt asked for Excel "where the other reports have it"; the market, dues and activity CSVs also have no Excel).
- **Owner dashboard calls:** 11 API calls on load (was 8): two activity summaries and the latest market's product totals (D40 still open).
- **Expiring window:** no shared constant existed; `EXPIRING_SOON_DAYS = 30` in `owner-reports.ts` matches the 30-day literal of the Stock page and dashboard.
