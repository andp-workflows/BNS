# OPS ↔ e-commerce contract

**Status: implemented by `apps/shop` (TASK-17). No OPS endpoint was added or changed.** Beyond the table below the shop reads `GET /batches` (nearest expiry with stock = best before). Since TASK-21 (D86) it calls no `farmer-market` endpoint: no market days, no billing. OPEN-1 (auth) is built as a Staff user (D66); OPEN-3 is built as reading the order when the customer opens it.

What the website backend can use today. **Existing OPS endpoints only — nothing new.** Updated in TASK-13 WP-A (stock leaves at packing; website orders are checked against available stock).
Base URL: the OPS API. All responses are wrapped as `{ "data": … }`.

| Need | Call | Notes |
| --- | --- | --- |
| Product list | `GET /products?active=true&website=true` | `website=true` can only be set on products that are active **and** `approvalStatus = APPROVED` (enforced on save), so this list is already sellable. Price = `sellingPrice`. |
| Availability | `GET /orders/availability?productIds=<id>,<id>` | `[{ productId, saleableStock, committed, available }]`. `saleableStock` = non-expired batch stock (unchanged). `committed` = quantities on PENDING/CONFIRMED orders not packed yet. `available` = max(saleableStock − committed, 0). No reservation table. |
| Create order | `POST /orders` `{ customerId, orderType: "WEBSITE", items: [{ productId, quantity }], notes? }` | Price comes from Product Master; sending `unitPrice` → 400. Customer must exist, be active, not merged (else 400). Order starts `PENDING`. **WEBSITE:** any line above `available` → 409 `Not enough stock for <product>: N available` and nothing is created (checked under a per-product lock, so two orders cannot both take the last unit). DIRECT orders beyond `available` are created with `warnings: [{ productId, requested, available }]`. |
| Payment status | `GET /orders/:id` → `paymentStatus` | `UNPAID` · `PARTIAL` · `PAID` (TASK-08). Payment is recorded with `POST /payments { orderId, mode, amount }`. |
| Order status | `GET /orders/:id` → `status`, `invoiceStatus`, `dispatchStatus` | `status`: PENDING → CONFIRMED → DISPATCHED → DELIVERED, or CANCELLED. A WEBSITE order is not dispatched until `paymentStatus = PAID` (409 "Website orders must be paid before dispatch"). |
| Stock | (packing, OPS side) | Stock leaves the batches when the order is packed (batch + quantity recorded per order, `GET /orders/:id` → `packedLines`). Cancelling a packed, not dispatched order (Owner only) returns the stock to the same batches; a dispatched order cannot be cancelled. |
| Customer | `POST /customers`, `GET /customers?q=` | Match by phone before creating, to avoid duplicates. |

## OPEN — for Parth

1. **Auth for the website backend.** OPS uses user JWTs (`POST /auth/login`, short-lived access + refresh). A server-to-server credential (a dedicated Staff user? an API key?) is not decided.
2. **Stock timing.** Built default (D18, awaiting confirmation): stock leaves at packing; availability subtracts unpacked open orders; WEBSITE orders beyond available are refused.
3. **Webhook vs polling.** No webhooks exist. The website would poll `GET /orders/:id` for payment/dispatch changes until this is decided.
