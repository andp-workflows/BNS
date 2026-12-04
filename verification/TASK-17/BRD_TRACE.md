# TASK-17 · BRD v1.2 trace update
n> **Correction 25 Nov 2026 (TASK-18):** this trace counted API tests and did not check screens. Seven lines have no OPS screen. See `verification/TASK-18/BRD_AUDIT.md`.

`verification/TASK-16/BRD_TRACE.md` stays as written on 22 Nov 2026. This file closes its one gap.

| TASK-16 line | Was | Now | Evidence |
|---|---|---|---|
| W-2 (R82–R84) Customer-facing website: product catalog, cart, ordering | Gap | **Built + tested** (`apps/shop`) | Shop e2e E01–E13 (catalogue, filters, product, bag, checkout, payment, stock races, tracking), E28 (no gateway); `verification/TASK-17/e2e/summary.txt` |
| 16-6 Website pages for ordering | Gap | **Built + tested** | Same; `design-parity.md` (78 of 78 rows present) |

Totals after TASK-17: 93 lines, 80 built + tested, 7 built + UI-checked, 1 built (content blocked), 5 blocked on people, **0 gaps**.

What the website still waits for is content and choices, not code: a gateway (D68), words, photos, policies and the delivery rule (D69, D70), a domain (D41), the service account on the server (D66), and approved real products (D01). Until a gateway exists, `SHOP_PAYMENT_PROVIDER=none` takes orders unpaid.

Not built because the BRD excludes them: customer accounts, OTP, ratings and reviews.
