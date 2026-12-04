# TASK-02 Customers (Phase A) — Verification Report

Synthetic data only. Branch task/02-customers.

| ID | Status | Evidence |
| --- | --- | --- |
| M1 migrate deploy | PASS | migration-log.txt — exit 0; 17 migrations incl. 2026111600000_customers_phase_a applied to fresh bhini_task02_verify |
| M2 migrate status | PASS | migration-log.txt — "Database schema is up to date!", exit 0 |
| E1 | PASS | test-summary.txt (T1 test 1 passed) + api-log.md — live: "+91 90000 00021" 201 (phoneNormalized 9000000021); same name "9000000021" 409 with existingCustomers; "Test Log B" confirmDifferentPerson 201 with [shares phone with <id>]; listed in A possible-duplicates as SHARED_PHONE |
| E2 | PASS | test-summary.txt (T1 test 2 passed) + api-log.md — live: Staff create 201 / edit 200 (updatedById set); Staff merge 403; Owner merge 200 (1 order moved); source hidden from ?q list; target profile shows moved order |
| E3 | PASS | test-summary.txt (T1 test 3 passed) + api-log.md — live: merge into self 400; merge already-merged source 409 |
| E4 | PASS | test-summary.txt (T1 test 4 passed) + api-log.md — live: market orders 9000000002 "Walk Test" ×2 → same customerId; "Other Person" → different customer with [shares phone with <id>]; no-phone order → customerId NULL (e2e) |
| E5 | PASS | test-summary.txt (T1 test 5 passed) + api-log.md — live: GIFT + customerId 201 and in giftsAndSamples (1); IN + customerId 400 "customerId is allowed only for GIFT or SAMPLE movements" |
| E6 | PASS | test-summary.txt (T1 test 6 passed) + api-log.md — live: Test Customer A liveDues=300 (Sale.pendingAmount 300 only), ordersAwaitingPayment=1, historicalMarkedPending=250, historicalPaymentNotRecorded=300 (not in liveDues); e2e: 400 / 1 / 999 / 555 |
| E7 | PASS | test-summary.txt (T1 test 7 passed) + api-log.md — synthetic xlsx: preview 0 DB rows; commit 4 orders / 5 lines / 3 customers; re-commit "already imported" 0 new rows; productId all NULL; live Orders/Sales/StockMovements/Payments counts unchanged. Live CLI run: preview→commit→commit again exit 0/0/0, 5 inserted then 0 |
| E8 | PASS | test-summary.txt (T1 test 8 passed) + api-log.md — disposable DB deployed to previous migration, two customers with same phone in different formats inserted, migrate deploy succeeded; both rows backfilled 9000000077 (phone not unique per correction 1, so no duplicate note) |
| C1 | PASS | 01-list.png — search "Test Customer" → 5 rows; row A: Test Customer A +91 90000 00001 15 Nov 2026 ₹300.00 |
| C2 | PASS | 02-duplicate-409.png — "Customer already exists A customer with this phone exists: Test Customer A, Test Customer B. Open profile: Test Customer"; Open profile visible=true, Add as a different person visible=true; API 409 in api-log.md (E1) |
| C3 | PASS | 03-profile-summary.png — 4 cards visible=true; historical card (amber, dashed): "From old sheets – unverified Marked pending ₹250.00 Payment not recorded ₹300.00"; contains "dues"=false |
| C4 | PASS | 04-tab-orders.png — 7 lines; expected content present=true; |
| C5 | PASS | 05-tab-market.png — 4 lines; expected content present=true; |
| C6 | PASS | 06-tab-gifts.png — 2 lines; expected content present=true; |
| C7 | PASS | 07-tab-historical.png — 36 lines; expected content present=true; raw label shown=true, note "Recd GPay" shown=true |
| C8 | PASS | 08-duplicate-banner-owner.png — Owner sees "Possible duplicate: Test Customer C" banner; merge button visible=true |
| C9 | PASS | 09-duplicate-banner-staff.png — Staff sees banner, merge buttons=0; API staff POST /customers/<C>/merge → 403 (api-log.md) |
| C10 | PASS | 10-after-merge.png — merged profile shows 2 orders (its own + the merged customer's, ₹800 combined); source hidden from list=true |
| C11 | PASS | 11-shared-phone-flag.png — banner "Possible duplicate: Test Customer A Shares phone with this customer (+91 90000 00001) but has a different name. Merge into this customer"; notes carry "[shares phone with <id>]" |
| R1 | BLOCKED | C:\BhiniData\history does not exist on this machine; no real import run, no real-import-counts.md written |
| T1 | PASS | test-summary.txt — TASK-02 e2e 8/8 passed on fresh bhini_task02_e2e |
| T2 | PASS | test-summary.txt — TASK-01 e2e regression 9/9 passed on bhini_task02_t01e2e |
| T3 | PASS | test-summary.txt — unit tests 152 passed, 0 failed (17 gated e2e skipped) |
| T4 | PASS | test-summary.txt — nest build exit 0, apps/api/dist/main.js exists |
| T5 | PASS | test-summary.txt — next build exit 0 |

Totals: 26 PASS, 0 FAIL, 1 BLOCKED
