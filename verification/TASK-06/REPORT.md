# TASK-06 Farmers Market (BRD v1.2 §10.4) — verification report

Branch `task/06-farmers-market` from `origin/in-progress` (04defdc). Not pushed. `bhini_naturals` not touched.
Krishna's farmer-market module is the base; every change modifies it (no parallel flow). All data synthetic.

## Results

| ID | Status | Evidence |
| --- | --- | --- |
| E1 venues | PASS | Same date at two venues 201/201; same date + venue (trimmed) 409 — api-log.md |
| E2 status rules + audit | PASS | DRAFT→CLOSED 409; Staff unlock 403; Owner unlock 200; CLOSED→anything 409; 4 audit rows — api-log.md |
| E3 stage rules | PASS | PRE_ORDER on LOCKED 409; walk-in/stock/movement/order/sale on CLOSED 409 — api-log.md |
| E4 stock-sent guard | PASS | gift/sample/damage reduce market remaining; oversell 400 "Only 1 left at this market…"; return adds back |
| E5 concurrency | PASS | Two parallel walk-ins of 6 with 10 sent → one 201, one 400 (FOR UPDATE) |
| E6 no double count | PASS | Lot stock 41 = Σ movements that count against the lot (market gift/sample/damage excluded) |
| E7 pending by market | PASS | `?marketDayId=` returns 1 (₹100) for the day, 0 for another; customer liveDues ₹100 |
| E8 day-close | PASS | Staff close with unaccounted 409 (lists lines); Owner no note 400; Owner with note 200; CSV 200 |
| E9 pre-order import | PASS | preview writes 0; commit 2 orders/2 items; re-run 0 new; LOCKED day refused; 1 unmatched column reported |
| S1 two venues, one date | PASS | 01-market-days-two-venues-one-date.png |
| S2 status buttons, unlock Owner only | PASS | 02-status-buttons-owner-unlock.png, 02b-status-buttons-staff-no-unlock.png |
| S3 walk-in mid-entry, remaining per product | PASS | 03-walk-in-panel-mid-entry.png |
| S4 oversell refused | PASS | 04-oversell-refused.png ("Only 5 left at this market for Test Oil 25g batch T06-OIL-B") |
| S5 day-close unaccounted flagged | PASS | 05-day-close-unaccounted-flagged.png |
| S6 Owner close requires note | PASS | 06-owner-close-dialog-note-required.png (note found in activity log) |
| S7 pending filtered by market day | PASS | 07-pending-payments-by-market-day.png |
| R1 TASK01–05 e2e regression | PASS | 9/9, 8/8, 19/19, 7/7, 5/5 — test-summary.txt |
| R2 unit | PASS | 212/212 |
| R3 api build / web build | PASS | exit 0 / exit 0 |

**Totals: 19 PASS, 0 FAIL.** Lint: 4 pre-existing API lint errors on unchanged lines (listed in test-summary.txt).

## Gap table

| BRD line | Krishna file / function | Before | Change |
| --- | --- | --- | --- |
| Market day per date + venue | `schema.prisma` MarketDay; `create-market-day.dto.ts`; repository `createMarketDay` | One market day per date, no venue | `venue` (required, trimmed); unique (date, venue); migration `20261119000000_market_day_venue` (existing rows → "Unspecified") |
| DRAFT → LOCKED → CLOSED | service `updateMarketDayStatus` | Any status to any status, no audit | Allowed: DRAFT→LOCKED, LOCKED→DRAFT (Owner only), LOCKED→CLOSED; CLOSED final; every change in AuditLog |
| Pre-orders before market, walk-ins at market | service `createOrder` / order items | Orders on any day status | PRE_ORDER only in DRAFT; WALK_IN not on CLOSED; stock DRAFT/LOCKED; sales on CLOSED 409 |
| Can't sell more than sent | repository `createFarmerMarketMovement`; sales repository `create` | Checked lot stock only | `assertMarketAvailable` (FOR UPDATE) on market remaining for movements + FARMER_MARKET sales |
| Gift/sample/damage at market | reports repository movement reports | Counted against lot and again via market | `countsAgainstLot` used in reports and TASK-05 invariant test; "Counts Against Lot" column in exports |
| Fast walk-in entry | controller (new `POST market-days/:id/walk-in`), repository `createWalkIn` | Order + items + sale as separate calls | One call: order + items + sales + payment (Cash/UPI or Pending); web Walk-in panel |
| Day-close reconciliation | reports service `getDayCloseReport`; new `GET market-days/:id/stock-lines` | Product-level mismatch only | Per product + batch lines, unaccounted = remaining ≠ 0; close rules; CSV `GET /reports/export/day-close/:id/csv`; web panel |
| Pending payments by market | sales `getPendingPayments` | All pending only | `?marketDayId=`; payments page market-day filter |
| Pre-order import from Google Form | `prisma/import-history.ts` | — | `--source preorders --market-day <id>`; DRAFT only; idempotent; counts-only report |

## Notes

- Krishna's existing "Market Stock" table on the market-day page shows product/batch IDs because its endpoint does not include the relations (pre-existing; visible in screenshot 03). Not changed.
- Pre-order import writes customer names/phones from the form into the DB (as the form intends); reports carry counts only.
