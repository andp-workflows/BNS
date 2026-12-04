# TASK-13 WP-B — Market preparation: product totals and pre-order vs extra stock

Branch `task/13b-market-prep` from `in-progress` (20104d3, WP-A merged). Synthetic data, disposable databases (dropped). No schema change.
Coverage closed: R27 (consolidate quantities product-wise), R28 and R04 (extra stock shown; dashboard card in WP-C).

## Acceptance

| ID | Status | Evidence (`task13b.e2e.spec.ts`, api-log.md, screenshots) |
| --- | --- | --- |
| B1 | PASS | pre-orders A 3 + B 1, A 2; walk-in A 1; sent A 8 (two batches), C 2 → A pre-ordered 5, sent 8, extra 3, short 0; B 1 / 0 / 0 / short 1; C 0 / 2 / extra 2 / 0. The walk-in is not pre-ordered |
| B2 | PASS | a CANCELLED pre-order of A 4 is not counted; totals pre-ordered 6, sent 10, extra 5, short 1 |
| B3 | PASS | Market Day Sheet, Packing/Checking and Day-close prints each carry "Totals by product" with total row 6 / 10 / 5 / 1; product-totals CSV rows and total equal the API |
| B4 | PASS | Staff: product-totals 200, the three prints 200, product-totals CSV 403 (same rule as the other market CSVs) |
| B5 | PASS | TASK06 e2e 7/7 unchanged; TASK11 e2e 5/5 (print routes) |
| B-S1 | PASS | 01 desktop (Owner): Preparation by product, Test Soap short 1 highlighted, extra total 5 = API, "Product totals CSV" button shown |
| B-S2 | PASS | 02 at 390×844 (Staff): same table, CSV button hidden, 0 px overflow, no control cut off |
| B-S3 | PASS | 03 Market Day Sheet print (Staff) with "Totals by product", total 6 / 10 / 5 / 1 |
| R | PASS | API tsc 0, API lint 0, web tsc 0, web lint 1 old warning; unit tests pass |

## Changes

- `farmer-market/product-totals.ts`: one computation (D47) — pre-ordered = PRE_ORDER items of the day, cancelled orders left out; sent = market stock; extra = max(sent − pre-ordered, 0); short = max(pre-ordered − sent, 0); per-product rows plus totals (`totals.extra` is the "extra carried" figure WP-C shows for the latest closed market).
- `GET /farmer-market/market-days/:id/product-totals` (Staff and Owner).
- Prints: "Totals by product" section on the Market Day Sheet, the Packing/Checking sheet and the Day-close summary.
- `GET /reports/export/market-day/:id/product-totals/csv` (Owner only, class-level rule).
- Web: "Preparation by product" table on the market day (short highlighted), Owner-only CSV button.
- DECISIONS_PENDING D47.

## Notes

- No API cancels a market order today (`FarmerMarketOrderStatus.CANCELLED` exists in the schema only); the test sets it directly to prove cancelled pre-orders are left out.
- The print service reads the totals through `PrismaService` (global module) rather than a new `ReportsRepository` method.
