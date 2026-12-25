# TASK-26 report: Amrita's open issues

Branch `task/26-client-issues`. Decisions: D105–D109 in `docs/DECISIONS_PENDING.md`.

## Issues

| Issue | Cause | What was done | Commit |
|---|---|---|---|
| Invoice | An order must be confirmed and have a payment, and the screen did not say so. **Bug:** a payment marked PENDING could not be saved at all. The manual also gave the wrong order of steps. | Ready orders are listed first; the others say what is missing, with a link to confirm the order or record the payment. The order screen shows the next step and "Create invoice". PENDING saves with amount 0. The payment rule is unchanged (D30, D106). | `fa3db16` |
| Bulk batch → packets | The batch name must equal the product name; a mismatch gave an empty list with no reason. The demo batch had such a name. | Product names are suggested; the pack screen explains the reason; **Add packet size** on the same screen; the Owner can point the batch at the right product; demo seed fixed. | `fa3db16`, `d4312c1` |
| Raw materials that arrive | Missing. Outside BRD v1.2 (D108), built on instruction. | **Raw Materials** in the Make menu: Add material, Receive, Receipts with filter and Excel, Excel import. On hand goes down when a batch uses material; using too much warns and does not block. No costs. | `d4312c1` |
| Website font | Her choice, Option 1. | Merriweather Sans everywhere on the website; old fonts removed there. The staff system is unchanged. | `0ed5b46`, `04bda42` |
| Landing page | — | Compared with her sketch and the meetings: `LANDING_PARITY.md`. Previews in `landing/`. | — |

**How it was reproduced:** on a local copy with the same code and the same synthetic data as staging, because the staging Owner password was not available.

**Database:** one additive migration, `20261225000000_raw_material_receipts` (two new tables). Nothing existing changes.

## Tests

New: `apps/api/src/raw-materials/task26.e2e.spec.ts` (9 tests) and `apps/shop/e2e/client-issues.e2e.mjs` (18 screen tests).

Full regression on `19c4475` (later commits only change documents):

| Check | Result |
|---|---|
| API e2e, 21 suites | all pass |
| API unit | 234 pass |
| Shop unit / shop e2e (with axe and contrast) | 38 / 38, 31 / 31 |
| Market e2e / client issues e2e | 7 / 7, 18 / 18 |
| Builds, typecheck, lint, palette (api, web, shop, ui) | pass |
| Staff-system sweep: every screen, Owner and Staff, 390 / 834 / 1440 | 132 views, 0 problems |
| Crawl: every page and button, staff system and website | 0 findings |

The computer slept for about 2.5 hours in the middle of the run. Suites 07 and 08 and the crawl failed because of that, and all three passed when run again.

## Live staging

__LIVE__
