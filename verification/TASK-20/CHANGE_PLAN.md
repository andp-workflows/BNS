# TASK-20 · Change plan

Order of work after the client confirms the meeting notes. Each package is its own branch from `in-progress`, merged with `--no-ff` after the full regression (17 OPS suites + TASK18, API unit, shop unit and e2e, market e2e, OPS sweep, axe). Never `main`.

| Package | Content | Size | Depends on | Can start with defaults now | Waits on |
|---|---|---|---|---|---|
| **P1** | TASK-19 close-out: rerun market e2e and crawler at `c6dd61c`, REPORT.md, merge into `in-progress`, push | **S** (2 h) | — | yes (merge is clean) | Parth's OK to merge (Q24) |
| **P2** | Website content: C1 Our Story + founder, C3 contact button, C4 remove all market information and website billing | **M** (1½ days) | P1 | yes: placeholders, contact from config, market removal | Amrita: Q7, Q8, Q14, Q15, Q16 |
| **P3** | Reviews (C2: model, Owner screen, website side panel / bottom sheet) + subscriptions (C3: model, footer form, Owner list and export) | **L** (2½–3 days) | P1; P4 for the review upload | model, screens and empty states | Amrita + Parth: Q9–Q13 (scope OK first) |
| **P4** | Excel templates, `.xlsx` uploads and `.xlsx` exports (C5) | **L** (2½–3 days) | P1 | yes | Q17, Q18 |
| **P5** | Three prices (C6), incl. stored market sale prices | **L** (3–4 days) | P1, P4 (product import template), P2 (website shows website price only) | schema with all three = today's price | Q2–Q6; the migration window |
| **P6** | Fixes from C7: D83 gift customer, D84 pre-order edit/cancel, D62/D76 unpaid hold, D60/D67, D63/D69/D74 delivery, D66 role, K1 | **M–L** (2–4 days, each item S–M) | P1 | only where the answer has a default | Q19–Q23 |

**Total** about 11–15 working days if everything is confirmed; the critical path is P5 (prices).

## Package details

**P1 · TASK-19 close-out (S)**
- Rerun at `c6dd61c`: `market.e2e.mjs` (7 tests), crawler; reset the demo; rehearsal.
- Write `verification/TASK-19/REPORT.md`; merge `task/19-ui-ux` → `in-progress` (`--no-ff`), push `in-progress`, three hashes.
- Tests to add: none.

**P2 · Website content (M)**
- C1: `about.founder` in config, founder section `#founder`, "Meet the founder →" link. C3 contact dialog in the footer.
- C4: remove market fetches, sections, copy and billing from `apps/shop`; redirect `/staff/login`; staff bill in OPS.
- Tests: E01 and E33 rewritten (no market text anywhere: a test that greps the rendered pages for "market", "stall", "venue"); founder anchor; contact dialog (keyboard, focus trap, axe); billing tests move to OPS (market.e2e M5 becomes an OPS sale).
- Docs: DEMO.md walkthrough (sell from OPS), USER_GUIDE Part 4 removed, RUNBOOK §14 env vars.

**P3 · Reviews and subscriptions (L)**
- Migration (additive): `Review`, `Subscriber`. API modules with Owner-only writes and lists, a visible-only read for the shop.
- OPS: Reviews and Subscribers screens (Owner group). Website: side panel / bottom sheet, footer subscribe form.
- Tests: API e2e (roles, visibility, validation, duplicates, export), shop e2e (panel, sheet, average, consent stored, rate limit), OPS sweep with the two new routes.

**P4 · Excel (L)**
- Shared template / upload helper on `exceljs` (already in the API). Opening stock and product templates first, then customers, pre-orders, reviews; `.xlsx` for every export.
- Tests: helper unit tests, template round-trip e2e per import, CSV/XLSX row-count parity for every export; the go-live data-load rehearsal rerun.

**P5 · Three prices (L)**
- Migration with backfill (all three = `sellingPrice`), `Sale.unitPrice` and `FarmerMarketOrderItem.unitPrice` stored at sale time, optional `VENDOR` order type; flows per the table in IMPACT.md C6; Product Master three fields; product import columns.
- Tests: per-flow price choice, history unchanged after a price change, migration on a disposable DB, demo seed; full regression.
- Rehearse the migration on a copy of the live database before deploy.

**P6 · Fixes (M–L)** one commit per item, each with its test; only those Parth approves.

## What not to do yet
- No real prices, reviews, founder text or contact details are invented; placeholders stay until Amrita sends them.
- No emails are sent by the system (C3).
