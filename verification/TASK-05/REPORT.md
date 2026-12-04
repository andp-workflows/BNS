# TASK-05 — Product-owner fixes + Module 5 Inventory (BRD 10.3 gaps)

Branch task/05-inventory. Synthetic data only. No new tables or migrations.

| ID | Status | Evidence |
| --- | --- | --- |
| M1 | PASS | migration-log.txt — migrate deploy exit 0 on fresh bhini_task05_verify (21 migrations, no new migration in TASK-05) |
| M2 | PASS | migration-log.txt — "Database schema is up to date!" |
| A1 formulation guard | PASS | Test Mist 100g (G) into Test Oil bulk → 400 "Test Mist 100g does not belong to formulation Test Oil"; unpacked unchanged; unit tests for the name rule |
| A2 seed safety | PASS | seed-plan.spec: client-changed price/active/website/approval/names unchanged after two seed runs; only NULL fields filled; new products PROVISIONAL, website off |
| A3 production paths | PASS | lot without bulk: production 100 → pack 40 → pack 30 → stock 70, pack 31 → 400; child-lot production → 409 "Stock for this lot comes from bulk batch TO-T1; pack it there"; Staff IN → 403; Σ lot stock = Σ signed movements per product (105/45/51) |
| A4 child-lot integration | PASS | child 100g lot: market transfer 10 + market return 4, inventory GIFT 2 (customer) + DAMAGE 1 → 60 → 51; order created, stock unchanged; stock-summary and CSV exports list the lot with batch number and expiry |
| B1 stock expiry view | PASS | 05-stock-expiry-filters.png — sorted by expiry; Expired / Expiring in 30 days filters |
| B2 movement rules | PASS | ADJUSTMENT → 400 "not supported"; RETURN needs a note; IN Owner-only with a note |
| B3 exports | PASS | stock CSV/Excel + Batch Owner, Bulk Batch; movement CSV/Excel + Batch Expiry (batch number, user name, timestamps already present) |
| S1 | PASS | 01-pack-dropdown-matching-only.png — options: Test Oil 100g (TEST-OIL-100G) / Test Oil 25g (TEST-OIL-25G) / Test Oil 50g (TEST-OIL-50G) (Test Mist 100g, same unit, not offered) |
| S2 | PASS | 02-wrong-formulation-refused.png — UI does not offer it; API 400 "Test Mist 100g does not belong to formulation Test Oil" |
| S3 | PASS | 03-lot-production-and-pack.png — production 100, packed 40 + 30 → lot stock 70, remaining 30; 31 refused in UI ("only 30 left", Pack disabled); row: T05-K-001 Test Toothbrush piece Direct 21 Dec 2027 70 Close |
| S4 | PASS | 04-child-lot-production-refused.png — child lot shows "Pack in bulk TO-V5", no production button; API 409 "Stock for this lot comes from bulk batch TO-V5; pack it there" |
| S5 | PASS | 05-stock-expiry-filters.png — "All (5) Expired (1) Expiring in 30 days (1) Sorted by expiry, soonest first"; sorted by expiry (first row = expired lot); "Expiring in 30 days" shows T05-SOON-001 only; "Expired" shows T05-EXP-001 only |
| S6 | PASS | 06-staff-stock-in-refused.png — Staff movement types: OUT, RETURN, DAMAGE, GIFT, SAMPLE (no IN, no ADJUSTMENT); API Staff IN → 403 |
| T1 TASK01_E2E | PASS | 9/9 |
| T2 TASK02_E2E | PASS | 8/8 |
| T3 TASK03_E2E (+A1/A3/A4) | PASS | 19/19 |
| T4 TASK04_E2E | PASS | 7/7 |
| T5 TASK05_E2E | PASS | 5/5 |
| T6 unit | PASS | 212 passed, 0 failed |
| T7 API build | PASS | exit 0, dist/main.js exists |
| T8 web build | PASS | exit 0 |

Known, not changed (existing farmer-market behaviour): market-day GIFT / SAMPLE / DAMAGE write a stock movement without changing lot stock (that stock already left the lot with the market transfer), so a movement sum counts them twice. The A3 invariant holds for warehouse and transfer/return flows.

Totals: 23 PASS, 0 FAIL, 0 BLOCKED
