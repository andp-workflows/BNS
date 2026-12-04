# TASK-07 API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | METHOD path | expected | actual | note |
| --- | --- | --- | --- | --- |
| E1 | POST /orders missing customer | 400 | 400 | Customer not found |
| E1 | POST /orders inactive customer | 400 | 400 | Customer is inactive |
| E1 | POST /orders merged customer | 400 | 400 | Customer was merged into another customer; use the surviving customer |
| E1 | POST /orders valid customer | 201 | 201 |  |
| E2 | POST /orders with unitPrice | 400 | 400 | ["items.0.price comes from Product Master"] |
| E2 | POST /orders 3 oil + 2 soap | 201 | 201 |  |
| E2 | stored prices / order total | 85.5, 120 / 531 | — | 85.5, 120 / 531 |
| E3 | PENDING→DISPATCHED | 400 | 400 | Invalid order status transition: PENDING -> DISPATCHED |
| E3 | PENDING→CONFIRMED | 200 | 200 |  |
| E3 | dispatch READY→DISPATCHED (DIRECT, unpaid) | 200 | 200 |  |
| E3 | order →DISPATCHED (packed + dispatched) | 200 | 200 |  |
| E3 | dispatch →DELIVERED | 200 | 200 |  |
| E3 | order →DELIVERED | 200 | 200 |  |
| E3 | DELIVERED→PENDING | 400 | 400 | Invalid order status transition: DELIVERED -> PENDING |
| E3 | DELIVERED→CONFIRMED | 400 | 400 | Invalid order status transition: DELIVERED -> CONFIRMED |
| E3 | DELIVERED→DISPATCHED | 400 | 400 | Invalid order status transition: DELIVERED -> DISPATCHED |
| E3 | DELIVERED→CANCELLED | 400 | 400 | Invalid order status transition: DELIVERED -> CANCELLED |
| E3 | PENDING→CANCELLED | 200 | 200 |  |
| E3 | CONFIRMED→CANCELLED | 200 | 200 |  |
| E4 | POST /invoices (CASH paid) | 201 | 201 |  |
| E4 | derived: none / PENDING / CASH / invoice | UNPAID / PENDING / PAID / INVOICED | 200 | as expected |
| E5 | GET /orders customerId | 200 (4) | 200 |  |
| E5 | GET /orders customerId+source=WEBSITE | 200 (3) | 200 |  |
| E5 | GET /orders customerId+status=CONFIRMED | 200 (1) | 200 |  |
| E5 | GET /orders customerId+from/to March 2031 | 200 (3) | 200 |  |
| E5 | GET /orders to inclusive 2031-03-02 | 200 (2) | 200 |  |
| E5 | GET /orders source=WEBSITE (all) | 200 (3) | 200 |  |
| E5 | GET /orders customerId page 2 size 3 | 200 (1) | 200 |  |
| E5 | GET /reports/export/orders/csv?customerId&source=WEBSITE | 200 | 200 |  |
| E5 | CSV rows with filters / new columns | 3 / present | 200 | 3 / present |
| E6 | GET /audit-logs?entityType=Order&entityId (owner) | 200 | 200 |  |
| E6 | audit entries | 3 with actor, from→to | 3 | ∅→PENDING; PENDING→CONFIRMED; CONFIRMED→CANCELLED |
| E6 | GET /audit-logs (staff) | 403 | 403 | Forbidden resource |
| E7 | PATCH /orders →DISPATCHED (WEBSITE unpaid) | 409 | 409 | Website orders must be paid before dispatch |
| E7 | PATCH /dispatches →DISPATCHED (WEBSITE unpaid) | 409 | 409 | Website orders must be paid before dispatch |
| E7 | PATCH /dispatches →DISPATCHED (WEBSITE after CASH) | 200 | 200 |  |
| E7 | PATCH /dispatches →DISPATCHED (DIRECT unpaid) | 200 | 200 |  |
| E8 | GET /orders/availability?productIds=oil,soap | 200 | 200 |  |
| E8 | saleable oil (30 + 20, expired 15 excluded) / soap | 50 / 0 | 200 | 50 / 0 |
| E8 | POST /orders 80 oil (50 available) | 201 | 201 |  |
| E9 | stock movements after setup vs after all order actions | 3 = 3 | — | 3 = 3; lot stock 15/20/30 |
