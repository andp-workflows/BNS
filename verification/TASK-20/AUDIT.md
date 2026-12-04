# TASK-20 · Audit before the meeting-note changes (29 Nov 2026)

Audit only: no feature or behaviour change. Details: `INVENTORY.md` (screens, endpoints, imports and exports), `BRD_AUDIT.md`, `IMPACT.md` (C1–C7), `CHANGE_PLAN.md`, `QUESTIONS.md`.

## 1. Repo state
| Ref | Commit | Contains |
|---|---|---|
| `origin/main` | `27b6291` | the old README-only main (release reverted on 25 Nov); untouched |
| `origin/in-progress` | `4cc8314` | TASK-01 to TASK-18 + the "Farmers Market" rename |
| `in-progress` (local) | `df546ba` | the above + the Staff dashboard (one commit, **not pushed** on its own; it is inside the TASK-19 branch, which is now pushed) |
| `task/19-ui-ux` | `c6dd61c` code, `92a08ae` with evidence | TASK-19 (logo, website from Amrita's sketch, Farmers Market screens, links, tests, docs); **now pushed** to origin as a backup; **not merged** |
| `task/20-audit` | this report | from `task/19-ui-ux`; reports only |
| local only | — | nothing: every commit is on a pushed branch. Not in git: the demo database and the test tools in `C:\temp` |

- **TASK-19 regression was green** (at `82f42fe`): OPS 17/17 suites 136/136 + TASK18 5/5, API unit 229, shop unit 43/43, shop e2e 33/33 (axe on 87 screens), typecheck, lint, palette, builds; OPS sweep 120 views with 0 differences in the measured checks. One exception: the market-day e2e passed 7/7 earlier but 6/7 in the chain (M7 hit the OPS login limit, not a product fault). The test was fixed in `c6dd61c` and has not been rerun yet.
- **`task/19-ui-ux` merges cleanly into `in-progress`** (`git merge --no-commit --no-ff` on a scratch branch: no conflicts, 132 files; aborted). `in-progress` is an ancestor of it.
- TASK-19 left open: rerun market e2e and crawler at `c6dd61c`, `REPORT.md`, the merge and push (P1 in the change plan).

## 2. Built, partly working, missing (TASK-19 code)
Crawl of the demo: **186 page views, 840 clicks, 81 links, 0 findings** (no broken page, no console error apart from the known K1 401, no dead button, no `undefined`/`NaN`/empty price/"₹ ₹", no sideways scroll at 390).

| App | Built + working | Partly working | Placeholder / stub | Missing, backend exists | Missing, no backend |
|---|---|---|---|---|---|
| OPS | 21 routes | 1 (Farmers Market: no customer on a market gift D83, no pre-order edit/cancel D84) | 0 | 4 (edit batch, edit bulk batch, pre-order import, customer history import) | 3 (product import, reviews, subscribers) |
| Website | 37 routes (9 with placeholder words) | 0 | 0 | 0 | 3 (reviews panel, contact button, subscribe) |

Endpoints: 146; **125 reached from a screen, 21 not** (mostly read helpers and the old `/sales` routes; the two that matter are batch and bulk-batch editing).
Imports and exports: one upload in OPS (opening stock, **CSV only**, CSV template); two XLSX importers exist only as server commands; 16 report exports, **7 with XLSX**, the rest CSV only.

## 3. Top issues
1. **Market sales are valued at today's price.** Walk-in sale lines store no price, and the sales and market reports multiply by the current `sellingPrice`. Any price change (and C6 especially) rewrites the value of past market sales. Fix inside C6 (store `Sale.unitPrice`).
2. **TASK-19 is not merged** into `in-progress`; the demo the client saw on 26 Nov was the TASK-18 code plus the rename and Staff dashboard. Close out first (P1).
3. **The website shows market data and market prices** (market days, venues, the home "Next market" tile, the market section, Contact, FAQ, promo strip, website billing). This conflicts with C4 and with C6's separate website price.
4. **Requested reviews (C2) and an email list (C3) are outside the BRD** (8.2 excludes reviews; no newsletter). They need the client's and Parth's OK before building.
5. **Imports are CSV-only for the Owner**; the Excel readers exist only for developers. C5 blocks a comfortable go-live data load and the C6 price list.
6. Open decisions still unanswered: D62/D76 (unpaid orders hold stock forever), D60/D67 (online card as HDFC), D63/D69/D74 (delivery area and charge), D66 (website account role), D83/D84 (small API changes).
7. Placeholders everywhere on the website (17 kinds): words, contact details, social links, policies (D80).

## 4. BRD
**87 of 93 lines built + tested (93.5%)**, up from 81 (87.1%) in TASK-18: the Farmers Market screens closed six of the seven gaps. Remaining: 1 gap (10.5-3, customer on a market gift, D83) and 5 blocked on people. Demo-able: 86 of 93 (92.5%). See `BRD_AUDIT.md`.

## 5. Change plan (sizes)
P1 TASK-19 close-out **S** · P2 website content (C1, C3 contact, C4) **M** · P3 reviews + subscriptions **L** · P4 Excel **L** · P5 three prices **L** (3–4 days, highest risk) · P6 fixes **M–L**. About 11–15 working days if all is confirmed. See `CHANGE_PLAN.md`.

## 6. Notes on method
- Demo reset and started at the TASK-19 code; the crawl ran on `bhini_demo` and changed its data (orders, sales); the demo should be reset before the next showing. `bhini_naturals` was not touched.
- Screenshots are JPEG at 1440 and 390 per route and role, in `screens/` (`<role>-<width>-<route>.jpg`).
