# TASK-15 · WP-15D — One billing UI: `BillingPad` in the OPS market day

Branch: `task/15d-billing-pad` from `in-progress` @ `5681daf` (WP-15C merged). Synthetic data only (disposable DB `bhini_t13_verify`, seeded: a LOCKED market day with two oil batches (SYN-OIL-A, SYN-OIL-B) and soap at the stall, and a DRAFT day).

## What changed

| Item | Where |
|---|---|
| The old walk-in panel (one line per save, dropdowns) is replaced by the shared `BillingPad` | `market-events/page.tsx`; `walk-in-panel.tsx` removed |
| OPS adapter: existing calls only | `market-events/ops-billing.ts` |
| Pay later: optional **Amount due**, kept from the old panel (empty = full amount, as before) | `packages/ui/src/billing/BillingPad.tsx` |
| Category chips 40 → 44 px | same |

### OPS adapter (no API change; 0 files under `apps/api` touched)

- **Tiles:** `GET /farmer-market/market-days/:id/stock-lines`, one tile per stock line (product + batch). Two batches give two tiles; nothing is auto-picked. That is a change: the old panel auto-picked the batch when only one was sent.
- **Price and category:** `GET /products` (read-only; stock-lines carries neither). Mismatch reported in WP-15A.
- **Sale:** `POST /farmer-market/market-days/:id/walk-in` with the same payload shape as before, `{ lines:[{productId,batchId,quantity}], payment:{status, mode? | pendingAmount?}, customerName?, customerPhone? }`.
  - Cash → `PAID/CASH`; UPI → manual confirm, `PAID/UPI`; Card → `PAID/HDFC` (already accepted by the API); Pay later → `PENDING`.
  - A bill can now carry several lines in one sale (the endpoint already took 1–20 lines).
- **Error words:** the same `apiError` helper and fallback ("Could not save the sale.").

### Kept as before

- Billing only appears on a **LOCKED** day; the server still refuses otherwise with the same message.
- The server prices the sale, refuses oversell, and names pending customers (D17: "Walk-in" or "Walk-in <last 4 of phone>").
- Stall stock refreshes after each sale, and the market page refreshes its totals (`onSaved`).
- Staff and Owner both sell, as before.
- Prices and totals are visible to Staff here. `GET /products` is open to every role, and the TASK-13 "no ₹" rule was for the Staff home dashboard only. The old panel showed no prices; the canvas billing shows them. **Please confirm** (proposed decision, see below).

## Acceptance

| ID | Check | Result | Evidence |
|---|---|---|---|
| D-E2E | TASK-06 e2e suite passes unchanged (7/7). The full API regression passed on the WP-15C merge; WP-15D changes no API file | PASS | `r15d-06.txt` |
| D-3TAP | Cash sale: **3 taps after the items** (Charge → Cash → Next customer); stall soap 8 → 7 | PASS | `pad-done-1280.png` |
| D-2BATCH | Oil shows **2 tiles** (SYN-OIL-A, SYN-OIL-B); sold 2 + 1 → A 4 → 2, B 5 → 4 | PASS | `pad-sell-834.png`, `pad-pay-834.png` |
| D-OVERSELL | A tile stops at stall stock (disabled at 2 of 2; the bill holds 2) | PASS | run log |
| D-LATER | Pay later with phone 9000000099 → Dues lists "Walk-in 0099"; part-paid sale with Amount due 50 of ₹120 → Dues shows 50 | PASS | `pad-later-390.png`, `pad-done-390.png` |
| D-S390 / 834 / 1280 | Screenshots; axe 0 serious/critical; no overflow; no pad button under 44 px; tiles 118 px (≥ 112) | PASS | `pad-390.png`, `pad-834.png`, `pad-1280.png` |
| D-LOCK | DRAFT day: no billing shown | PASS | run log |
| D-BUILD | web tsc, lint (incl. palette check), `next build`; `@bhini/ui` tsc + lint | PASS | — |

## Proposed decision (to record with the TASK-15 decisions)

- **Staff see prices and the bill total in market billing.** Needed to charge the customer. The data was already readable by Staff; only the old panel didn't display it.

## Handoff checkpoint

- Next: WP-15E (print sheets and invoice PDF; only `reports-print.service.ts` and `invoice-pdf.service.ts` in `apps/api`).
- The shop's salesperson view (TASK-14) reuses `BillingPad` with its own adapter; a gateway UPI QR appears only when that adapter implements `createUpiQr`.
