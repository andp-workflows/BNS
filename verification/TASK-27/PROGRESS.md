# TASK-27 progress

Branch `task/27-client-review` from `in-progress` `1022ed5`. Local test stack: database `bhini_t17_t27`, ports 4270 / 5270 / 5370.
Test names are explained at the top of `CHANGE_MAP.md`.

## Phases
- [x] A. Change map, blockers, summary: `b302ba9`
- [x] B. Live bugs: Close day, walk-in message, packed stock: `d040fc6`, `c2cf879`, `3e1af5f`
- [x] C. Website check, landing list, product template: `687ada9`
- [x] D. Orders, invoices, payments, shipping: `d040fc6`, `c2cf879`
- [x] E. Products, batches, packing: `c2cf879`; `SKU_BATCH_OPTIONS.md` (nothing built)
- [x] F. Farmers market: `d040fc6`, `3e1af5f`
- [x] G. UX tests, glossary, no dead ends: `30580c8`, `bb24664`, `7dcca5c`, `6dc5f19`
- [x] H. Seed, regression, rehearsal, docs, push, report

## Definition of done (task file §12)
- [x] CHANGE_MAP.md covers R1–R32 plus X1–X6, each with app, screen, change, test and status
- [x] BLOCKERS.md printed early (26 Dec)
- [x] Close day (A-CLOSE, M7, W6), walk-in message (A-WALK, M3), packed-stock result (P1, P2)
- [x] Shop font leftover fixed and live: `39309c6` + `1022ed5`, test E50, `verification/TASK-26/font-fix/`
- [x] No market data on the website: E51
- [x] Orders: A-INV, A-PEND, A-SHIP, A-LATER, O1, O3–O5, UX1–UX4, W7; `after/order-page-*.png`
- [x] Latest first P5; labels P3; packing wizard P1, P2, UX5; `after/ux5-pack.png`
- [x] Farmers market: A-PLAN, A-RES, A-LIST, A-EDIT, A-FORM, A-WALK, A-CAR, A-CLOSE, A-REPORT, A-CARRY, M1–M9, K2–K4, UX6–UX11, W1–W6; `walkthrough/`
- [x] UX tasks within budget (UX1–UX11, `UX_TASKS.md`); no dead ends NDE1–NDE5; `docs/GLOSSARY.md`; axe clean on 198 page views (`sweep.e2e.mjs`)
- [x] SKU_BATCH_OPTIONS.md, LANDING_PENDING.md, `docs/templates/product-master.xlsx` (A-TPL), WALKTHROUGH.md rehearsed (7/7, `walkthrough/`), USER_GUIDE.md, MANUAL_UPDATES.md
- [x] Full regression green (table in `REPORT.md`); branch pushed and hash compared with GitHub; `in-progress` is still `1022ed5`
- [x] REPORT.md written; final message printed at the end of the session
