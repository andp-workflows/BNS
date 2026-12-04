# TASK-05 API log

A-rows: TASK03_E2E suite (disposable DB). S-rows: live API on bhini_task05_verify. No tokens or passwords recorded.

| ID | METHOD path | expected | actual | note |
| --- | --- | --- | --- | --- |
| A1 | POST /bulk-batches/:id/pack Test Mist 100g (G) into Test Oil bulk | 400 | 400 | Test Mist 100g does not belong to formulation Test Oil |
| A3 | POST /batches/:id/production 100 (lot without bulk) | 201 | 201 |  |
| A3 | POST /batches/:id/production/:pid/pack 40 | 201 | 201 |  |
| A3 | POST /batches/:id/production/:pid/pack 30 | 201 | 201 |  |
| A3 | POST /batches/:id/production/:pid/pack 31 | 400 | 400 | Cannot pack 31. Remaining unpacked quantity is 30. |
| A3 | lot stock after 40 + 30 packed | 70 | 200 | 70 |
| A3 | POST /batches/<child lot of TO-T1>/production | 409 | 409 | Stock for this lot comes from bulk batch TO-T1; pack it there |
| A3 | POST /inventory/stock-movements IN (staff) | 403 | 403 | Only the Owner can record stock IN (opening stock or a correction) |
| A4 | POST /farmer-market/market-stocks child 100g lot qty 10 | 201 | 201 |  |
| A4 | POST /farmer-market/market-movements RETURNED 4 | 201 | 201 |  |
| A4 | POST /inventory/stock-movements GIFT 2 + customer | 201 | 201 |  |
| A4 | POST /inventory/stock-movements DAMAGE 1 | 201 | 201 |  |
| A4 | POST /orders for Test Oil 100g (orders do not move stock yet) | 201 | 201 |  |
| A4 | child 100g lot: transfer 10, return 4, gift 2, damage 1, order 2 | 60 → 51; order leaves stock unchanged | 200 | 60 → 51; stock-summary + CSV exports list the lot with batch number and expiry |
| A3 | Σ Batch.currentQuantity vs Σ(IN+RETURN−OUT−DAMAGE−GIFT−SAMPLE) | equal per product | 200 | oil25: lots 105 = movements 105; oil50: lots 45 = movements 45; oil100: lots 51 = movements 51 |
| B2 | IN Staff / IN no note / ADJUSTMENT / RETURN no note / RETURN with note | 403 / 400 / 400 / 400 / 201 | as expected | TASK05_E2E |
| B3 | stock + movement exports, CSV + Excel | batch number, expiry, user name, timestamp | present | TASK05_E2E |
| S2 | POST /bulk-batches/:id/pack Test Mist 100g into Test Oil bulk | 400 | 400 | Test Mist 100g does not belong to formulation Test Oil |
| S4 | POST /batches/<TO-V5/TEST-OIL-25G>/production | 409 | 409 | Stock for this lot comes from bulk batch TO-V5; pack it there |
| S6 | POST /inventory/stock-movements IN (staff) | 403 | 403 | Only the Owner can record stock IN (opening stock or a correction) |
