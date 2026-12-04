# TASK-10 API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | METHOD path | expected | actual | note |
| --- | --- | --- | --- | --- |
| E1 | POST RM with batchId (Staff A) | 201 | 201 |  |
| E1 | POST RM with bulkBatchId (Staff B) | 201 | 201 |  |
| E1 | POST RM with both ids | 400 | 400 | Give exactly one of batchId or bulkBatchId |
| E1 | POST RM with neither id | 400 | 400 | Give exactly one of batchId or bulkBatchId |
| E1 | card RM list / lot stock before→after | Coconut oil / unchanged | — | Coconut oil / 40→40 |
| E2 | GET /raw-material-references/materials | 200 | 200 |  |
| E2 | distinct names (Coconut oil entered twice) | Beeswax, Coconut oil | — | Beeswax, Coconut oil |
| E3 | GET /audit-logs?entityType=Batch&entityId | 200 | 200 |  |
| E3 | audit actions (actor) / card owner, creator, producer, packer | batch.create+production+pack (A) / Owner, A, A, A | — | batch.create+batch.pack+batch.production (A) / Task 10 Owner, Staff A, Staff A, Staff A |
| E4 | child lot card: created by / packer / owner | Owner (bulk) / B / B | — | Task 10 Owner (bulk) / Staff B / Staff B |
| E5 | GET /reports/incentive-summary?groupBy=employee&from=<marker> | 200 | 200 |  |
| E5 | Staff A |  | — | {"BATCH_CREATED":1,"PRODUCTION_ENTRY":1,"RAW_MATERIAL_REF":2,"PACKING":1} · units 40 · stock qty 0 · total 5 |
| E5 | Staff B |  | — | {"PACKING":1,"MARKET_ENTRY":1} · units 100 · stock qty 1 · total 2 |
| E5 | Owner |  | — | {"PAYMENT_UPDATE":1} · units 0 · stock qty 0 · total 1 |
| E5 | grand total / units / stock qty / STOCK_UPDATE (the 2 pack IN movements) | 8 / 140 / 1 / 0 | — | 8 / 140 / 1 / 0 |
| E6 | GET summary groupBy=product&from=<marker> | 200 | 200 |  |
| E6 | groupBy=product: rows / grand total / units | — / 8 / 140 | — | Test Soap 100g:6, (no product):1, Test Oil 25g:1 / 8 / 140 |
| E6 | GET summary groupBy=batch&from=<marker> | 200 | 200 |  |
| E6 | groupBy=batch: rows / grand total / units | — / 8 / 140 | — | T10-L5:5, (no batch):1, T10-L0:1, TO-T10/TEST-T10-OIL-25G:1 / 8 / 140 |
| E7 | GET summary groupBy=employee&to=<before marker> | 200 | 200 |  |
| E7 | GET /reports/export/incentive-summary/csv?groupBy=employee&from=<marker> | 200 | 200 |  |
| E7 | before-marker A RM refs / Owner payments; CSV rows / total vs API | 2 / 0; 3 / 8 | — | 2 / 0; 3 / 8 |
| E8 | GET /reports/incentive-summary (no params, Staff) | 200 | 200 |  |
| E8 | legacy keys | email, employeeName, isActive, role, totalActivities, totalQuantity, userId | — | email, employeeName, isActive, role, totalActivities, totalQuantity, userId |
| E9 | GET summary groupBy=employee (Staff) | 403 | 403 | The activity summary is Owner only |
| E9 | GET summary CSV (Staff) | 403 | 403 | Forbidden resource |
| E9 | GET summary no params (Staff) | 200 | 200 |  |
| E10 | movements/orders/payments/sales and lot stock, before → after | unchanged | — | {"movements":7,"orders":1,"payments":1,"sales":0} → {"movements":7,"orders":1,"payments":1,"sales":0}; lot 40 → 40 |
