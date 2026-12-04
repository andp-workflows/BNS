# TASK-08 Payments & pending dues (BRD v1.2 §10.8) — verification report

Branch `task/08-payments` from `origin/in-progress` (0f4ff73). Not pushed. `bhini_naturals` not touched.
Krishna's Payment + Sale + SalePaymentTransaction are the base. No new tables, no ledger, no credit/discount/refund rules. All data synthetic.

## Results

| ID | Status | Evidence |
| --- | --- | --- |
| E1 no payment | PASS | order 2×500: UNPAID, due 1000 — api-log.md |
| E2 paid | PASS | CASH 1000 → PAID, due 0 |
| E3 partial → paid + history | PASS | 400 → PARTIAL due 600; set 1000 → PAID; history ∅→400, 400→1000 |
| E4 refusals | PASS | 1200 on 1000 → 400; PENDING with 50 → 400; CANCELLED order → 400 |
| E5 corrections | PASS | Staff 1000→400 → 403; Owner → 200, audited 1000→400 by Owner |
| E6 safe retry | PASS | PATCH {amount:1000} twice → 1000; history still 2 entries |
| E7 market collection | PASS | 500 → collect 200 → due 300 → collect 300 → PAID; 1 more → 400 "Amount exceeds pending or already cleared" |
| E8 race | PASS | 2 parallel collects of 300 on 500 → one 200, one 400; pending 200, 1 transaction |
| E9 one source per sale | PASS | POST /sales with orderId + pending → 400; legacy order-linked pending 777 not in dues |
| E10 one number everywhere | PASS | profile / dues view / customers list / pending report = 900 / 900 / 900 / 900 |
| E11 pay before dispatch | PASS | WEBSITE PARTIAL → 409; PAID → 200; DIRECT PARTIAL → 200 |
| E12 CSV = API | PASS | MARKET 2 rows ₹500; customer 2 rows ₹900; PARTIAL 5 rows ₹2300 — all match |
| S1 dues tab + customer totals | PASS | 01-dues-tab-customer-totals.png |
| S2 collect dialog (PARTIAL) | PASS | 02-collect-dialog-partial-order.png |
| S3 payment history | PASS | 03-payment-history-order.png |
| S4 overpayment refused | PASS | 04-overpayment-refused.png |
| S5 order badges | PASS | 05-order-list-payment-badges.png (UNPAID / PARTIAL / PAID) |
| S6 dashboard ₹ | PASS | 06-dashboard-pending-dues-rupees.png (₹1,600.00) |
| R1 TASK01–07 e2e | PASS | 9/9, 8/8, 19/19, 7/7, 5/5, 7/7, 9/9 |
| R2 unit | PASS | 218/218 |
| R3 api build / web build | PASS | exit 0 / exit 0 |

**Totals: 21 PASS, 0 FAIL.**

## E10 customer — dues before / after

Customer X: order ₹1000 with ₹400 collected; market walk-in ₹500 pending with ₹200 collected; historical UNKNOWN ₹999.

"Before" is what the previous code computes for this data (read from the old rules); "After" is measured in E10.

| Where | Before (TASK-02/07 rules) | After (one rule) |
| --- | --- | --- |
| Profile liveDues | ₹300 (Sale.pendingAmount only; the order's ₹600 missing) | ₹900 |
| Customers list dues | ₹300 | ₹900 |
| Order payment badge | PAID (any non-PENDING payment) | PARTIAL, due ₹600 |
| Pending payments report | 1 row (market sale) | 2 rows, ₹900 |
| Dashboard | a count of pending sales | ₹ total of all dues |
| Historical UNKNOWN ₹999 | not counted | not counted |

## Gap table

| BRD line | Krishna file / function | Before | Change |
| --- | --- | --- | --- |
| One dues figure | customers `sumLiveDues`, `listActivity` SQL; reports `getPendingPaymentReport`; sales `findPendingPayments`; orders `paymentStatusOf` | Each place summed its own way; order Payment ignored for dues | `payment/dues.ts` used everywhere: order due = total − collected; market due = Sale.pendingAmount (orderId null only) |
| Partial payments visible | orders `paymentStatusOf` | UNPAID / PENDING / PAID by mode | UNPAID / PARTIAL / PAID by amount; WEBSITE dispatch needs PAID |
| Valid payments | `payment.service.createPayment / updatePayment` | Any amount, any order, overwrite without trace | Not on CANCELLED; ≤ order total; PENDING ⇒ 0; cumulative set (retry-safe); lowering Owner only; audited; `GET /payments/:id/history` |
| Safe market collections | `sales.repository.clearSalePayment` | Read-then-write (two parallel collections could both pass) | One conditional UPDATE; status, transaction and audit in the same tx |
| No double count | `sales.service.create` | Order-linked Sale could carry pending money too | Order-linked pending sale → 400; old rows ignored by the rule |
| One dues view | — | Only pending-by-market | `GET /payments/dues` + CSV; Dues tab with filters, customer totals, Collect, History |
| Dashboard in ₹ | web dashboard | Count of pending sales | ₹ total from the same rule |

## Notes

- **CANCELLED orders owe nothing** and don't appear in dues (status still reads UNPAID on the order).
- **Market "collected"** = the sale's payment transactions; a market row is PARTIAL once anything is collected. Market sales have no stored total, so the Total column is "—".
- **"Already cleared"** is now the same 400 as "too much" (one conditional update); it was a 409 before.
- **Earlier tests changed only where the old rule was encoded:** TASK-02 test 6, TASK-07 E4, two sales unit tests.
- `GET /payments/dues` loads open orders in memory to compute dues; fine at today's volume.
