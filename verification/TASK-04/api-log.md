# TASK-04 API log

E-rows: TASK04_E2E suite (supertest, disposable DB). S-rows: live API on bhini_task04_verify. Tokens/passwords never recorded.

| ID | METHOD path | expected | actual | note |
| --- | --- | --- | --- | --- |
| E-A1 | PATCH /products/:id sellingPrice 100→120.5 | audit before/after | 200 | before {sellingPrice:100} after {sellingPrice:120.5} |
| E-A2 | PATCH /users/:id role ADMIN; POST reset-password | audit, no secrets | 200 / 201 | before {role:EMPLOYEE} after {role:ADMIN}; no password/hash in any audit row |
| E-A3 | POST /customers/:id/merge | audit on both | 200 | customer.merge + customer.merged-into |
| E-A4 | POST /bulk-batches/:id/pack; over-pack | audit; refused = no log | 201 / 400 | bulk.pack by Staff; audit count unchanged after 400 |
| E-A5 | GET /audit-logs (staff) | 403 | 403 | |
| E-A6 | transaction with audit write, then throw | no log | rolled back | audit count unchanged, price unchanged |
| E-R1 | receipt-book preview / commit / commit | 0 / 9 / 0 rows | 0 / 9 / 0 | HDFC copies counted once (2); live tables unchanged |
| A4 | GET /audit-logs (staff) | 403 | 403 | "Forbidden resource" |
| A1 | GET /audit-logs (owner) | 200 | 200 | 9 entries |
