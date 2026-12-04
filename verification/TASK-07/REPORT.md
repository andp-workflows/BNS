# TASK-07 Orders (BRD v1.2 §10.6 + §10.7 default) — verification report

Branch `task/07-orders` from `origin/in-progress` (2203a66). Not pushed. `bhini_naturals` not touched.
Krishna's orders module is the base; no new tables, no stock reservation/deduction/restock, no e-commerce UI. All data synthetic.

## Results

| ID | Status | Evidence |
| --- | --- | --- |
| E1 customer check | PASS | missing / inactive / merged → 400 with reason; valid → 201 PENDING — api-log.md |
| E2 price from master | PASS | `unitPrice` sent → 400 "price comes from Product Master"; stored 120 / 85.5; total 531 |
| E3 transitions | PASS | PENDING→DISPATCHED 400; full path to DELIVERED ok; DELIVERED→any 400; CANCELLED from PENDING and CONFIRMED |
| E4 derived statuses | PASS | none UNPAID · PENDING payment PENDING · CASH PAID · invoice INVOICED (detail and list) |
| E5 filters + export | PASS | source/status/date (IST day, `to` inclusive)/customer exact counts; paging + X-Total-Count; CSV 3 rows + 4 new columns |
| E6 history | PASS | create + 2 changes = 3 entries with actor, ∅→PENDING, PENDING→CONFIRMED, CONFIRMED→CANCELLED; Staff GET audit 403 |
| E7 pay before dispatch | PASS | WEBSITE unpaid → 409 via `/orders` and via `/dispatches`; after CASH 200; DIRECT unpaid 200 |
| E8 availability | PASS | 30 + 20 = 50 (expired 15 excluded); ordering 80 → 201 |
| E9 no stock movement | PASS | movements 3 = 3; lot stock unchanged 15/20/30 |
| S1 order form | PASS | 01-order-form-prices-availability.png |
| S2 list, filters, badges | PASS | 02-order-list-filters-badges.png |
| S3 export with filters | PASS | 03-export-with-filters.png (downloaded CSV: 1 row for WEBSITE + CONFIRMED) |
| S4 detail history (Owner) | PASS | 04-order-detail-history-owner.png |
| S5 website dispatch refused | PASS | 05-website-dispatch-refused.png |
| R1 TASK01–06 e2e | PASS | 9/9, 8/8, 19/19, 7/7, 5/5, 7/7 |
| R2 unit | PASS | 218/218 |
| R3 api build / web build | PASS | exit 0 / exit 0 |

**Totals: 17 PASS, 0 FAIL.**

## Gap table

| BRD line | Krishna file / function | Before | Change |
| --- | --- | --- | --- |
| Valid customer on an order | `orders.service.createOrder` | Any customer id (FK error → 500 if missing) | Must exist, be active, not merged → 400 with reason |
| Price from Product Master | `create-order.dto.ts`, `order.repository.createOrder`, web order form | Client sent `unitPrice` (server ignored it); form had an editable price | `unitPrice` rejected (400); form shows read-only price, line and order totals |
| Order status visibility | `findAllOrders`, `findOrderById` | Order status only | + `paymentStatus`, `invoiceStatus`, `dispatchStatus` (derived, `orders/order-status.ts`); badges in list |
| Find orders | `GET /orders`, reports `exportOrders*` | All orders, no filters | `source, status, from, to, customerId, page, pageSize`; export takes the same filters + 4 new columns; web filter bar + Export; "Market pre-orders" link |
| Order history | `createOrder`, `updateOrderStatus`, dispatch `updateRelatedOrderStatus` | Nothing recorded | AuditService entries (actor, from→to) incl. changes made through Dispatch; Owner-only History panel |
| Payment before dispatch (§10.7) | `updateOrderStatus`, `dispatch.service.updateDispatchStatus` | No payment check | `canDispatch(order)`: WEBSITE needs PAID → 409; used by both paths |
| Stock awareness | — | None | `GET /orders/availability` (display only); "Available: N" + yellow warning |
| OPS ↔ e-commerce | — | — | `docs/ecommerce-ops-contract.md` (existing endpoints only) |

## Notes

- **Dispatch path:** Krishna's Dispatch moves the order to DISPATCHED/DELIVERED itself. Without a change there, O6 and O5 would be bypassed, so the dispatch service calls the same `canDispatch` and records the order change in history. These are the only edits outside the orders files.
- **Paging:** dispatch, packaging, invoices, payments and the dashboard read `GET /orders` as one full list. So paging applies only when `page`/`pageSize` is sent (default 25); without it the full filtered list is returned. The total comes back in `X-Total-Count` (CORS now exposes it).
- **Date filters** use the India day (IST): `to=2026-11-30` includes the whole of 30 Nov IST.
- **Old tests:** two earlier e2e tests sent `unitPrice` (already ignored by the server); removed to match O2.
