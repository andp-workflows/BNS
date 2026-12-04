# TASK-13 WP-A API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | check | expected | actual | note |
| --- | --- | --- | --- | --- |
| A15 | GET /packagings/:id/batch-options | 200 | 200 |  |
| A15 | batch-options for product A | B2, B1, B3 (expired BX and empty B0 left out); nothing selected | — | T13A-B2, T13A-B1, T13A-B3 |
| A1 | PATCH packaging PACKED lines B1×2 + B2×1 (Staff) | 200 | 200 |  |
| A1 | B1 / B2 stock before → after; sales; audit | B1 −2, B2 −1; 2 OUT + 2 Sales with orderId/batchId/stockMovementId; audit units 3, 2 lines; lot = Σ movements | — | B1 10→8, B2 10→9; 2 sales; audit units 3, 2 lines |
| A13 | employee summary after the pack (Staff) | {ORDER_PACKED:1}, orderUnits 3, no STOCK_UPDATE | — | {"ORDER_PACKED":1}, orderUnits 3 |
| A2/A3 | PACKED: totals 1 ≠ ordered 2 | 400 | 400 | Test Oil 25g: packed 1, ordered 2 |
| A2/A3 | PACKED: totals 3 ≠ ordered 2 | 400 | 400 | Test Oil 25g: packed 3, ordered 2 |
| A2/A3 | PACKED: batch of another product | 400 | 400 | That batch is not for Test Oil 25g |
| A2/A3 | PACKED: expired batch | 400 | 400 | Batch T13A-BX is expired and cannot be packed |
| A2/A3 | PACKED: 2 from a batch with 1 left | 409 | 409 | Only 1 left in batch T13A-B3 of Test Oil 25g |
| A2/A3 | PACKED: no lines | 400 | 400 | Choose the batch and quantity for every product before marking packed |
| A2/A3 | movements / sales / orders and batch stock after the 6 refusals | unchanged; packaging still PENDING | — | unchanged; PENDING |
| A4 | 2 × pack last unit of R1 in parallel | 200 + 409 | 409, 200 | Only 0 left in batch T13A-R1 of Test Mist 50ml |
| A5 | PACKED again (already packed) | 409 | 409 | This order is already packed |
| A6 | pack 4 × C from C1 | 200 | 200 |  |
| A6 | C saleable/committed/available: before → open order 4 → packed | 10/0/10 → 10/4/6 → 6/0/6 | — | 10/0/10 → 10/4/6 → 6/0/6 |
| A7 | WEBSITE 7 × C (available 6) | 409 | 409 | Not enough stock for Test Balm 20g: 6 available |
| A7 | WEBSITE 6 × C (available 6) | 201 | 201 |  |
| A7 | 2 × WEBSITE 4 × E in parallel (available 6) | 201 + 409 | 201, 409 | |
| A8 | DIRECT 2 × C (available 0) | 201 | 201 |  |
| A8 | DIRECT beyond available: warnings | [{requested 2, available 0}] | — | [{"requested":2,"available":0}] |
| A9 | Staff cancels packed order | 403 | 403 | Only the Owner can cancel a packed order (its stock goes back) |
| A9 | Owner cancels packed order | 200 | 200 |  |
| A9 | B1 / B2 after Owner cancel; RETURN movements; sales report | +2 / +1; 2 RETURN; order not in report | — | 8→10 / 9→10; 2 RETURN; in report: no |
| A14 | pack WEBSITE 1 × A from B1 | 200 | 200 |  |
| A14 | dispatch READY | 200 | 200 |  |
| A14 | dispatch DISPATCHED (unpaid WEBSITE) | 409 | 409 | Website orders must be paid before dispatch |
| A14 | POST /payments ₹100 | 201 | 201 |  |
| A14 | dispatch DISPATCHED (paid) | 200 | 200 |  |
| A10 | Owner cancels a DISPATCHED order | 400 | 400 | Invalid order status transition: DISPATCHED -> CANCELLED |
| A14 | dispatch DELIVERED | 200 | 200 |  |
| A11 | POST /sales DIRECT with orderId of a packed order | 409 | 409 | This order was packed; its stock and sales were recorded at packing |
| A12 | pack 2 × A | 200 | 200 |  |
| A12 | dues total before → after packing; this order due | unchanged; 150 (200 − 50) | — | 1430 → 1430; 150 |
| A16 | orders with legacy order-linked stock sales (fresh DB) | 0 | — | 0 |
