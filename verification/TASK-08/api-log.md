# TASK-08 API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | METHOD path | expected | actual | note |
| --- | --- | --- | --- | --- |
| E1 | order 2×500, no payment | UNPAID / due 1000 | — | UNPAID / due 1000 |
| E2 | POST /payments CASH 1000 | 201 | 201 |  |
| E2 | after CASH 1000 | PAID / due 0 | — | PAID / due 0 |
| E3 | POST /payments CASH 400 | 201 | 201 |  |
| E3 | PATCH /payments/:id amount 1000 | 200 | 200 |  |
| E3 | GET /payments/:id/history | 200 | 200 |  |
| E3 | status / history | PARTIAL 600 → PAID; 2 entries | — | PAID; ∅→400, 400→1000 |
| E4 | POST /payments 1200 on 1000 order | 400 | 400 | Amount 1200 is more than the order total 1000 |
| E4 | POST /payments PENDING 50 | 400 | 400 | A PENDING payment records nothing collected: amount must be 0 |
| E4 | POST /payments on CANCELLED order | 400 | 400 | Cannot take a payment on a CANCELLED order |
| E5 | PATCH 1000→400 (staff) | 403 | 403 | Only the Owner can lower the collected amount (a correction) |
| E5 | PATCH 1000→400 (owner) | 200 | 200 |  |
| E5 | audit of the correction | 1000→400 by Owner | — | 1000→400 by ADMIN |
| E6 | PATCH amount 1000 (1st) | 200 | 200 |  |
| E6 | PATCH amount 1000 (retry) | 200 | 200 |  |
| E6 | amount / history after retry | 1000 / 2 entries (retry adds none) | — | 1000 / 2 |
| E7 | collect 200 of 500 | 200 | 200 |  |
| E7 | collect 300 of 300 | 200 | 200 |  |
| E7 | collect 1 more | 400 | 400 | Amount exceeds pending or already cleared |
| E8 | 2 × parallel collect 300 on 500 | 200 + 400 | 200 + 400 | Amount exceeds pending or already cleared |
| E8 | pending / transactions after race | 200 / 1 | — | 200 / 1 |
| E9 | POST /sales DIRECT orderId PENDING 400 | 400 | 400 | Record order dues through the order's payment |
| E9 | legacy order-linked pending sale 777 in dues? | no (order due 1000 only) | — | no (order due 1000) |
| E10 | customer X: profile / dues view / customers list / report (dashboard source) | 900 / 900 / 900 / 900 | — | 900 / 900 / 900 / 900; historical UNKNOWN 999 excluded |
| E11 | dispatch WEBSITE PARTIAL | 409 | 409 | Website orders must be paid before dispatch |
| E11 | dispatch WEBSITE PAID | 200 | 200 |  |
| E11 | dispatch DIRECT PARTIAL | 200 | 200 |  |
| E12 | GET /payments/dues/export/csv?source=MARKET | 200 | 200 |  |
| E12 | CSV vs API (source) | 2 rows / ₹500 | — | 2 rows / ₹500 |
| E12 | GET /payments/dues/export/csv?customerId=<id> | 200 | 200 |  |
| E12 | CSV vs API (customerId) | 2 rows / ₹900 | — | 2 rows / ₹900 |
| E12 | GET /payments/dues/export/csv?status=PARTIAL | 200 | 200 |  |
| E12 | CSV vs API (status) | 5 rows / ₹2300 | — | 5 rows / ₹2300 |
