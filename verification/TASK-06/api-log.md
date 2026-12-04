# TASK-06 API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | METHOD path | expected | actual | note |
| --- | --- | --- | --- | --- |
| E1 | POST market-days 2031-05-01 Baner | 201 | 201 |  |
| E1 | POST market-days 2031-05-01 Aundh | 201 | 201 |  |
| E1 | POST market-days 2031-05-01 " Baner " (duplicate) | 409 | 409 | A market day already exists for this date at Baner |
| E2 | PATCH status DRAFT→CLOSED (skip) | 409 | 409 | A DRAFT market day can only move to LOCKED |
| E2 | PATCH status DRAFT→LOCKED (staff) | 200 | 200 |  |
| E2 | PATCH status LOCKED→DRAFT (staff) | 403 | 403 | Only the Owner can unlock a market day |
| E2 | PATCH status LOCKED→DRAFT (owner) | 200 | 200 |  |
| E2 | PATCH status DRAFT→LOCKED again (staff) | 200 | 200 |  |
| E2 | PATCH status LOCKED→CLOSED nothing sent (staff) | 200 | 200 |  |
| E2 | PATCH status CLOSED→LOCKED (owner) | 409 | 409 | A CLOSED market day is final and cannot change |
| E2 | PATCH status CLOSED→DRAFT (owner) | 409 | 409 | A CLOSED market day is final and cannot change |
| E2 | audit entries for the 4 successful status changes | 4 | 200 | 4 |
| E3 | POST /farmer-market/orders PRE_ORDER on LOCKED day | 409 | 409 | Pre-orders can only be entered while the market day is in DRAFT status |
| E3 | POST /farmer-market/orders WALK_IN on LOCKED day | 201 | 201 |  |
| E3 | POST market-stocks 10 on LOCKED day | 201 | 201 |  |
| E4 | walk-in sell 6 | 201 | 201 |  |
| E4 | market GIFT 1 | 201 | 201 |  |
| E4 | market SAMPLE 1 | 201 | 201 |  |
| E4 | market DAMAGED 1 | 201 | 201 |  |
| E4 | walk-in sell 2 more (1 left) | 400 | 400 | Only 1 left at this market for Test Oil 25g batch T06-LOT-A |
| E4 | market RETURNED 1 | 201 | 201 |  |
| E4 | GET stock-lines after return | remaining 0 | 200 | remaining 0 |
| E6 | lot A stock vs Σ countsAgainstLot movements | 41 = 41 | 200 | 41 = 41 |
| E5 | 2 × walk-in 6 in parallel (10 sent) | one 201 + one 400 | 201, 400 | Only 4 left at this market for Test Oil 25g batch T06-LOT-B |
| E7 | walk-in 1 PENDING ₹100 with phone | 201 | 201 |  |
| E7 | GET /sales/pending-payments?marketDayId=W | 200 | 200 |  |
| E7 | pending for day W / day P; customer liveDues | 1 (₹100) / 0; ₹100 | 200 | 1 (₹100) / 0; ₹100 |
| E8 | PATCH W → CLOSED (staff, 4 unaccounted) | 409 | 409 | Cannot close: stock is unaccounted (Test Oil 25g batch T06-LOT-B: 4 unaccounted). Ask the Owner to close with a note. |
| E8 | PATCH W → CLOSED (owner, no note) | 400 | 400 | A note is required to close with unaccounted stock (Test Oil 25g batch T06-LOT-B: 4 unaccounted) |
| E8 | PATCH W → CLOSED (owner, note) | 200 | 200 |  |
| E8 | GET /reports/export/day-close/W/csv | 200 | 200 |  |
| E3 | walk-in on CLOSED | 409 | 409 | Walk-in sales are entered while the market day is LOCKED (at the market) |
| E3 | market-stocks on CLOSED | 409 | 409 | Market stock can only be added while the market day is in DRAFT or LOCKED status |
| E3 | market-movements on CLOSED | 409 | 409 | Market movements can only be recorded for a LOCKED market day |
| E3 | POST /farmer-market/orders WALK_IN on CLOSED | 409 | 409 | Walk-in sales cannot be entered for a CLOSED market day |
| E3 | POST /sales FARMER_MARKET on CLOSED | 409 | 409 | Sales cannot be recorded for a CLOSED market day |
| E9 | pre-order import preview / commit / re-run / LOCKED | 0 rows; 2 orders + 2 items; 0 new; refused | — | preview 2 planned (DB 0); commit 2/2; re-run 0 new; LOCKED refused; unmatched 1 |
