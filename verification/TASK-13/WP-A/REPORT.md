# TASK-13 WP-A — Order fulfilment takes stock out (packing records product, batch, quantity)

Branch `task/13a-order-stock` from `in-progress` (9ce271c). Synthetic data, disposable databases (dropped). No schema change.
Coverage closed: R16, R17, R60, R64, R45 (OPS side), R84 (OPS side).

## Acceptance

| ID | Status | Evidence (`task13a.e2e.spec.ts`, api-log.md) |
| --- | --- | --- |
| A1 | PASS | DIRECT 3 × A packed B1 ×2 + B2 ×1 → B1 10→8, B2 10→9; 2 OUT movements (userId = Staff, customerId, note "Order xxxxxxxx packed") and 2 Sales with orderId, batchId, stockMovementId; audit `packaging.packed` with units 3 and 2 lines; every lot = Σ movements; `GET /orders/:id` → packedLines |
| A2 | PASS | totals 1 and 3 vs ordered 2 → 400; no lines → 400; nothing changed, packaging still PENDING |
| A3 | PASS | other product's batch → 400; expired batch → 400; 2 from a batch with 1 left → 409 "Only 1 left in batch …"; movements, sales and stock unchanged |
| A4 | PASS | two orders packing the last unit of a batch in parallel → 200 + 409; batch 0; one sale |
| A5 | PASS | packing an already packed order → 409; no second deduction |
| A6 | PASS | C saleable/committed/available 10/0/10 → open order 4: 10/4/6 → packed: 6/0/6 |
| A7 | PASS | WEBSITE 7 (available 6) → 409 "Not enough stock for Test Balm 20g: 6 available", no order created; 6 → 201; two parallel WEBSITE 4 of available 6 → 201 + 409 (per-product advisory lock) |
| A8 | PASS | DIRECT 2 with available 0 → 201 with `warnings: [{ productId, requested 2, available 0 }]` |
| A9 | PASS | cancel packed, not dispatched: Staff 403; Owner 200 → B1 +2, B2 +1 through 2 RETURN movements ("Order … cancelled"); audit `order.cancel_return`; sales report no longer lists the order; a cancelled order cannot get a dispatch |
| A10 | PASS | cancel a DISPATCHED order → 400 (as before) |
| A11 | PASS | `POST /sales` with the orderId of a packed order → 409 |
| A12 | PASS | dues total unchanged by packing (1430 → 1430); the order's due stays 150 (200 − 50 paid); no packing sale appears in dues |
| A13 | PASS | employee summary after the pack: Staff `{ORDER_PACKED: 1}`, orderUnits 3, no STOCK_UPDATE |
| A14 | PASS | WEBSITE: pack → READY → unpaid DISPATCHED 409 → pay → DISPATCHED → DELIVERED; one OUT movement for the order |
| A15 | PASS | batch-options lists B2, B1, B3 by expiry; expired BX and empty B0 left out; no selected/default field |
| A16 | PASS | fresh DB: 0 orders with legacy order-linked stock sales |
| A-S1 | PASS | 01/02 desktop: split 2 from lot A + 1 from lot B, Save enabled only when totals match; after save lot A 2→0, lot B 20→19 |
| A-S2 | PASS | 03 at 390×844: pack panel, 0 px horizontal overflow, no control cut off |
| A-S3 | PASS | 04 order detail "Packed from batches": lot A · 2, lot B · 1 |
| A-S4 | PASS | 05 order form "Available: 18" = API saleable 19 − committed 1 |
| R | PASS | after WP-A: TASK01–12 e2e (9, 8, 19, 7, 5, 7, 9, 12, 7, 10, 5, 9) all pass, TASK13A 12/12; unit 222/222; API + web tsc 0; API lint 0; web lint 1 old warning; API and web build 0 |

## Changes

- `inventory.repository.ts`: the stock-movement body is now `applyStockMovement(tx, …)`, called inside the caller's transaction; `createStockMovement` wraps it exactly as before (same checks, messages, guarded decrement).
- Packing (`PATCH /packagings/:id/status` PACKED) requires `lines`; one transaction claims the packaging (PENDING → PACKED, so it cannot run twice), then per line an OUT movement through the shared guarded decrement and an order-linked Sale; audit entry carries the lines and units.
- `GET /packagings/:id/batch-options`; `GET /orders/availability` adds `committed` and `available`; WEBSITE create checks available under `pg_advisory_xact_lock` per product; DIRECT returns `warnings`.
- Cancel after pack: Owner only, RETURN movements to the same batches, audit `order.cancel_return`; `canDispatch` refuses a CANCELLED order.
- `POST /sales` refuses an orderId of a packed order; the sales report leaves out sales of cancelled orders.
- Activity summary: OUT movements of order packing are not STOCK_UPDATE; ORDER_PACKED carries units, reported as `orderUnits` (separate from `unitsPacked`, which stays production packing); the summary CSV gains an "Order Units Packed" column at the end.
- Web: "Mark packed" panel (batch per product, "+ another batch", Save only when totals match), packed batches on the order detail, `available` and the website/direct warning on the order form.
- Docs: `docs/ecommerce-ops-contract.md`; DECISIONS_PENDING D18, D19 (built defaults), D31 (resolved), D45, D46 (new).

## Fixes on the way / deviations from the prompt (reported)

- The prompt names the audit action `order.pack`; the code already records packing as `packaging.packed` (read by the employee summary and "packed by"). The lines and units were added to that entry instead of a second action.
- No shared "soon" constant exists (the stock page and dashboard both use a 30-day literal).
- `canDispatch` (orders) now refuses a cancelled order: without it a cancelled, packed order with a dispatch record could still be dispatched after its stock was returned.
- `reports.repository.ts` holds the sales report query (the prompt said `reports/services/*`); the cancelled-order filter is there.
- Existing tests that asserted the old rule were updated: TASK-07 E8 (saleable now reflects packed orders) and E9, TASK-09 E7 (stock moves only at packing; invoices and dispatch still none), TASK-12 E6 (lots now 34 / 8 / 9 after the orders are packed). TASK-07/08/09/11/12 pack through `pack-lines.testing.ts`, which takes batches in the listed order.
- Packing success message was cleared by the details reload; fixed (found by A-S1).
- Packing uses the existing expiry rule (`expiryDate < now`), the same as stock issue and the stock summary.
