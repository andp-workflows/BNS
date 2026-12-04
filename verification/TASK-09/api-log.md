# TASK-09 API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | METHOD path | expected | actual | note |
| --- | --- | --- | --- | --- |
| E1 | POST /invoices #1 | 201 | 201 |  |
| E1 | POST /invoices #2 | 201 | 201 |  |
| E1 | POST /invoices #3 | 201 | 201 |  |
| E1 | 3 invoices | INV-2026-0001..0003 | — | INV-2026-0001, INV-2026-0002, INV-2026-0003 |
| E1 | 2 × parallel POST /invoices | 201 + 201, distinct | 201 + 201 | INV-2026-0004, INV-2026-0005 |
| E1 | POST /invoices with the clock in the next year | 201 | 201 |  |
| E1 | next-year invoice | INV-2027-0001 | — | INV-2027-0001 |
| E2 | invoice on DISPATCHED | 201 | 201 |  |
| E2 | invoice on DELIVERED | 201 | 201 |  |
| E2 | invoice on PENDING | 400 | 400 | Invoice can only be created for a CONFIRMED, DISPATCHED or DELIVERED order |
| E2 | invoice on CANCELLED | 400 | 400 | Invoice can only be created for a CONFIRMED, DISPATCHED or DELIVERED order |
| E2 | invoice with no payment | 400 | 400 | Payment is required before creating an invoice |
| E3 | PDF payment lines (no env) | Total Rs. 1,000.00 / Collected Rs. 400.00 / Due Rs. 600.00 / Status PARTIAL; no business lines | — | Total Rs. 1,000.00 / Collected Rs. 400.00 / Due Rs. 600.00 / Status PARTIAL / Mode CASH; business lines: none |
| E3 | PDF business lines with env set | 4 lines | — | Test address line / Phone: TEST-PHONE / Email: test@example.com / GSTIN: TEST-GSTIN |
| E4 | GET /reports/export/invoices/csv?from&to | 200 | 200 |  |
| E4 | CSV vs API (this year) | 8 rows / Rs. 8000 | — | 8 rows / Rs. 8000; due Rs. 600 |
| E5 | PATCH dispatch READY→DISPATCHED with notes | 200 | 200 |  |
| E5 | PATCH same status, notes only | 200 | 200 |  |
| E5 | GET /reports/export/dispatch/csv?status=DISPATCHED | 200 | 200 |  |
| E5 | dispatch CSV status=DISPATCHED vs GET /dispatches | 2 | — | 2 |
| E5 | GET /reports/export/dispatch/csv?status=READY | 200 | 200 |  |
| E5 | dispatch CSV status=READY vs GET /dispatches | 0 | — | 0 |
| E5 | GET /reports/export/dispatch/csv?status=DELIVERED | 200 | 200 |  |
| E5 | dispatch CSV status=DELIVERED vs GET /dispatches | 1 | — | 1 |
| E6 | GET /audit-logs?entityType=Packaging | 200 | 200 |  |
| E6 | packing audit / order packedBy | packaging.packed by Task 09 Staff / Task 09 Staff | — | packaging.packed by Task 09 Staff / Task 09 Staff |
| E7 | dispatch WEBSITE PARTIAL | 409 | 409 | Website orders must be paid before dispatch |
| E7 | dispatch DIRECT unpaid | 200 | 200 |  |
| E7 | stock movements after setup vs after all actions | 1 | — | 1 |
