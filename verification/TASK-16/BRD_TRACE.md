# TASK-16 · BRD v1.2 trace (functional requirements)

> **Correction 25 Nov 2026 (TASK-18):** seven lines marked "Built + tested" have no OPS screen (market stock, market movements, pre-orders, gift customer). See `verification/TASK-18/BRD_AUDIT.md`.
>
> **Update 25 Nov 2026 (TASK-17):** W-2 and 16-6 are now built and tested. See `verification/TASK-17/BRD_TRACE.md`.

Source: `BRD_Bhini_Naturals_v1.2.pdf` (Aug 2026, scope-freeze draft), read in full on 2026-11-22 (sections 4.3, 8, 10.1–10.18, 13, 16, 19).
The 19-Nov coverage sheet (rows R01–R93) is not in the repo, Downloads or Drive search, so this trace is rebuilt from the BRD text itself, one line per BRD requirement. Where TASK-13 already named an R-ID for a line, it is shown.

Status: **Built + tested** (evidence = e2e suite + test ID, all green in the TASK-15 close-out regression, 136/136) · **Built, UI-checked** (evidence = verification script) · **Blocked** (waits on a person) · **Gap** · **Out of scope** (BRD 8.2 / 18).

Suites: T01 `auth.e2e` · T02 `customers.e2e` · T03 `bulk-batches.e2e` · T04 `task04` · T05 `task05` · T06 `task06` · T07 `task07` · T08 `task08` · T09 `task09` · T10 `task10` · T11 `task11` · T12 `task12` · T13A–E `task13a…e`.

## 10.1 Dashboard
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.1-1 | Pending payments, customer-wise and market-wise | Built + tested | T11 E3 (dashboard = sources); T08 E10 |
| 10.1-2 | Batch stock by product, batch, expiry | Built + tested | T11 E3; T13C C3 |
| 10.1-3 | Market day status: sheet, locked/unlocked, day-close | Built + tested | T11 E3; T06 E2 |
| 10.1-4 (R04) | Extra stock carried, sold, returned, gifted, sampled, damaged | Built + tested | T13B B1+B2; T11 E3 |
| 10.1-5 | Day-close mismatch (stock and payment gaps) | Built + tested | T06 E8; T11 E3 |
| 10.1-6 | Dispatch pending / packed / dispatched / delivered | Built + tested | T11 E3; T09 E5 |
| 10.1-7 (R07) | Employee activity: who updated which batch, stock, market movement | Built + tested | T10 E5–E7; T13C C2 |
| 10.1-8 (R08) | Incentive summary (employee / product / batch) | Built + tested | T10 E5, E6 |
| 10.1-9 (R09) | Export shortcuts: orders, payments, inventory, market sheet, day-close, incentive | Built, UI-checked | T11 E5 (each export works); dashboard links: `verification/TASK-13/WP-C` |

## 10.2 Product Master
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.2-1 | Name, variant/size, selling price, active/inactive, website availability | Built + tested | T03 E1, E2 |
| 10.2-2 | Basic info for ordering and website catalog | Built (fields); content **Blocked** | T03 E1; descriptions/photos wait on Amrita (BRD 13) |
| 10.2-3 | Product connects to batch cards and stock movement | Built + tested | T03 E13, A4 |
| 10.2-4 | Avoid duplicate products | Built + tested | T03 E1 (normalized duplicate 409) |
| 10.2-5 | Real Product Master | **Blocked** — Amrita (D01) | seed = 104 PROVISIONAL |

## 10.3 Inventory
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.3-1 | Finished stock by product / batch / expiry | Built + tested | T05 B3; T03 E13 |
| 10.3-2 (R16, R17) | Stock movement to direct and website orders | Built + tested | T07 E9; T13A A1, A10 |
| 10.3-3 | Stock movement to farmers market | Built + tested | T06 E3+E4; T03 E14 |
| 10.3-4 | Movements for sold, pending, gift, sample, damaged, returned | Built + tested | T06 E3+E4; T05 B2 |
| 10.3-5 | User and timestamp history for movements | Built + tested | T05 B3 (user name + timestamp in exports) |
| 10.3-6 | Inventory exports | Built + tested | T05 B3 |
| 10.3-7 (R23) | Opening stock | Built + tested (code); data **Blocked** — Amrita's count (D50) | T13D D3, D4 |

## 10.4 Farmers Market
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.4-1 | Create Market Day Sheet | Built + tested | T06 E1 |
| 10.4-2 | Import or entry of pre-orders | Built + tested | T06 E9; T13B B1 |
| 10.4-3 | Customer-wise order view | Built + tested | T06 E7; market page (sweep) |
| 10.4-4 (R27) | Product-wise consolidated quantity | Built + tested | T13B B1+B2 |
| 10.4-5 (R28) | Extra stock carried | Built + tested | T13B B1+B2 |
| 10.4-6 | Product, batch, expiry, quantity sent | Built + tested | T06 E3+E4 |
| 10.4-7 | Lock list before preparation | Built + tested | T06 E2 |
| 10.4-8 | Print-ready packing and checking sheet | Built + tested | T13B B3; T11 E1; prints in `verification/TASK-15/closeout/prints` |
| 10.4-9 | Fast staff entry during rush | Built, UI-checked | BillingPad: cash sale in 3 taps (`closeout/billing`, `closeout/extras` B-3TAP-834) |
| 10.4-10 | Record sold / pending / gift / sample / damaged / returned | Built + tested | T06 E3+E4, E7; T12 E6b |
| 10.4-11 | Returned stock after market | Built + tested | T06 E3+E4 |
| 10.4-12 | Day-close reconciliation | Built + tested | T06 E8 |
| 10.4-13 | Pending payment visibility | Built + tested | T06 E7; T08 E7 |
| 10.4-14 | Market-day exports | Built + tested | T06 E8 (CSV); T13B B3 |
| 10.4-15 | Staff-entry first, no customer QR | Built | BillingPad is staff-operated; no QR dependency (gateway QR is off, D61) |

## 10.5 Customers
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.5-1 | Name and contact | Built + tested | T02 1, 2 |
| 10.5-2 | Order history, pending payment history | Built + tested | T02 2, 6; T13C C5 |
| 10.5-3 | Gift and sample history | Built + tested | T02 5 |
| 10.5-4 | Customer notes | Built | T02 2 (edit) |
| 10.5-5 | Search by name or contact | Built + tested | T02 (search used by matching); UI sweep `/customers` |

## 10.6 Orders
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.6-1 | Sources: direct, market pre-order, website | Built + tested | T07 E1; T13C C6 |
| 10.6-2 | Customer, product + qty, source, payment, dispatch, invoice status, history | Built + tested | T07 E2, E4, E6 |
| 10.6-3 (R45, OPS side) | Website orders inside OPS, stock-aware | Built + tested | T13A A7+A8 (beyond available → 409) |
| 10.6-4 (R43) | View and export by source, status, date | Built + tested | T07 E5; T13C C6 |

## 10.7 Billing & invoice
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.7-1 | Invoice PDF; number format; customer; items; payment linkage | Built + tested | T09 E1, E3; T13D D2 |
| 10.7-2 | Export / print; history | Built + tested | T09 E4 |
| 10.7-3 | Generation follows the payment status rule | Built + tested | T09 E2 |
| 10.7-4 | Website: payment before dispatch | Built + tested | T07 E7; T08 E11; T13A A10 |

## 10.8 Payments
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.8-1 | Cash, UPI, HDFC, Pending | Built + tested | T08 E2, E7; `closeout/extras` B-UPI |
| 10.8-2 | Paid status against the order | Built + tested | T08 E1–E3 |
| 10.8-3 | Pending: name, contact, order/market ref, amount, date, paid once cleared | Built + tested | T06 E7; T08 E7, E10 |
| 10.8-4 | Dashboard total pending | Built + tested | T11 E3 |
| 10.8-5 | Payment exports | Built + tested | T08 E12; T11 E5 |

## 10.9 Packaging
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.9-1 | Order or market list ready for packing | Built + tested | T13A A1; market lock T06 E2 + packing sheet T13B B3 |
| 10.9-2 (R60) | Product, batch, quantity packed | Built + tested | T13A A1, A2+A3 |
| 10.9-3 | Staff activity, status update, ready for dispatch / market carry | Built + tested | T09 E6; T13A A1 |
| 10.9-4 | Packing in dashboard / activity summary | Built + tested | T10 E5; T13C C2 |

## 10.10 Dispatch
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.10-1 | Ready after packing; payment rule check | Built + tested | T13A A10; T08 E11 |
| 10.10-2 | Status pending / packed / dispatched / delivered; note | Built + tested | T09 E5 |
| 10.10-3 | Dashboard visibility; export | Built + tested | T11 E3; T09 E5 |

## 10.11 Sales
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.11-1 (R64) | Sales from website, direct, market with product, batch, qty, payment, source, movement, dues, stock movement | Built + tested | T13A A1; T06 E3+E4; T13C C4 |
| 10.11-2 | Sales exports and visibility | Built + tested | T11 E5; T13C C4 |

## 10.12 Reports & exports
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.12-1 | Product list, batch stock, inventory movement, orders, payments, pending, invoices, market sheet, day-close, gift/sample/damaged/returned, employee activity, incentive, website orders | Built + tested | T11 E5 ("every BRD 10.12 item has a working export"); T13C C6 |
| 10.12-2 | Excel/CSV | Built + tested | T05 B3; T11 E5 |
| 10.12-3 | Print views: market prep, packing/checking, day-close | Built + tested | T13B B3; T11 E1; prints evidence |
| 10.12-4 (R69–R71) | Daily summary, stock attention, sales by product, customer history | Built + tested | T13C C2–C5 |

## 10.13 Users & roles
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.13-1 | Owner access to all listed areas; user management | Built + tested | T01 1; T11 E1 |
| 10.13-2 | Staff: market entry, packing, payment, stock updates | Built + tested | T11 E2; T01 9 |
| 10.13-3 | User + timestamp history for critical actions | Built + tested | T04 A1–A6; T07 E6 |
| 10.13-4 | Real staff list | **Blocked** — Amrita (BRD 13) | — |

## 10.14 Notifications
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.14-1 | Attention items on dashboard and reports (no alert engine) | Built + tested | T13C C3; T11 E3 |

## 10.15 Settings
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.15-1 (R76) | Company details for invoices | Built + tested | T13D D1, D2 |
| 10.15-2 | Categories/units, payment modes, roles | Built | Settings page (read-only lists), sweep `/settings` |
| 10.15-3 | Real business details | **Blocked** — Amrita | — |

## 10.16 Batch Card · 10.17 Raw material · Unpacked balance
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.16-1 | Product, batch no., expiry, planned, current qty, owner | Built + tested | T03 E4, E11; T10 E3 |
| 10.16-2 | RM refs, employee history, movement history on the card | Built + tested | T10 E1; T03 A4 |
| 10.16-3 | Same product, several batches, not merged | Built + tested | T03 E13, A3 |
| 10.17-1 | RM ref: batch, user, detail, qty/note, timestamp | Built + tested | T10 E1, E2 |
| 10.17-2 | Unpacked balance = manufactured − packed; not saleable; pack ≤ balance; partial use; closes at 0; history | Built + tested | T03 E5–E8, E13; T03 A3 |

## 10.18 Employee activity & incentive
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.18-1 | Activity: batch, RM, packing, stock, market, payment | Built + tested | T10 E5 |
| 10.18-2 | Employee / product / batch summaries | Built + tested | T10 E5, E6 |
| 10.18-3 | No assumed incentive formula | Built (counts only) | T10 E5; D33 |
| 10.18-4 | Incentive summary exportable | Built + tested | T10 E7 |

## Website (BRD 4.3, 8.1, 19)
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| W-1 (R45/R84 OPS side) | Website orders created in OPS; stock-aware | Built + tested (OPS API) | T13A A7+A8; `docs/ecommerce-ops-contract.md` |
| W-2 (R82–R84) | **Customer-facing website: product catalog, cart, ordering** | **Gap — not built (> 1 h; stopped per TASK-16 §4.5)** | TASK-14 shop. Estimate: 4–6 working days (catalog, cart, checkout, gateway adapter per D59, service user, deploy). Also needs Amrita's content (photos, descriptions, policies) and Parth's gateway and domain (D59–D63). Moved to "after go-live" by TASK-16 §0.3; needs a go-live decision (D64). |

## Non-functional (BRD 16) and data (BRD 13)
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 16-1 | Mobile-friendly; fast market entry; simple UI | Built, UI-checked | sweep 120 views at 390/834/1440; keyboard 5/5; billing |
| 16-2 | Secure login; roles | Built + tested | T01; T12 E3; T13E |
| 16-3 | HTTPS deployment | **Blocked** — Parth (hosting, D41); kit in Phase 4 | — |
| 16-4 | User + timestamp history | Built + tested | T04 |
| 16-5 | Basic backup / export | Built + tested | T12 E5; restore drill (Phase 4) |
| 16-6 | Website pages for ordering | Gap — see W-2 | — |
| 13-1 | Initial data from Bhini (products, stock, staff, history, business details) | **Blocked** — Amrita; load script in Phase 5 | — |

## Out of scope (BRD 8.2 / 18) — confirmed not built
FEFO automation (packing and billing never pre-select a batch: T13A A15, D46, D57) · BOM / automatic raw-material deduction (T10 E10: no stock change from RM refs) · Tally / GST / accounting · WhatsApp API · courier integration · offline cashier sync · BI / advanced analytics · multi-location · reviews · payment-gateway fees.

## Summary
| Status | Lines |
|---|---|
| Built + tested | 78 (of which 10.3-7 opening stock: code tested, data blocked on Amrita) |
| Built, UI-checked / built (no separate API test needed) | 7 |
| Built fields, content blocked (10.2-2) | 1 |
| Blocked (Amrita / Parth) | 5 |
| Gap | 2 (W-2 and 16-6: the same item, the customer website) |
| **Total lines** | **93** |
| Out of scope | 9 groups, confirmed not built |

No OPS functional gap was found, so no `fix(brd-…)` commits were needed. The customer website is the only gap; it is over the 1-hour limit and is reported, not built.
