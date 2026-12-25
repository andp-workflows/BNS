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

**Also fixed:** on a batch, the material's unit stayed empty if the name was typed before the materials list had loaded; the clean final run caught it (`b6199f8`).

**How it was reproduced:** first on a local copy with the same code and synthetic data. The packing problem was then seen on live staging too, on the demo batch, before it was fixed there on screen.

**Database:** one additive migration, `20261225000000_raw_material_receipts` (two new tables). Nothing existing changes.

## Tests

New: `apps/api/src/raw-materials/task26.e2e.spec.ts` (9 tests) and `apps/shop/e2e/client-issues.e2e.mjs` (18 screen tests).

Final full regression, one clean run on `b6199f8` (later commits only change documents and screenshots):

| Check | Result |
|---|---|
| API e2e, 21 suites | all pass |
| API unit | 234 pass |
| Shop unit / shop e2e (with axe and contrast) | 38 / 38, 31 / 31 |
| Market e2e / client issues e2e | 7 / 7, 18 / 18 |
| Builds, typecheck, lint, palette (api, web, shop, ui) | pass |
| Staff-system sweep: every screen, Owner and Staff, 390 / 834 / 1440 | 132 views, 0 problems (only the known 401 console line at sign-in) |
| Crawl: every page and button, staff system and website | 184 visits, 801 clicks, 0 findings |

An earlier clean run on the merge `935d11c` was stopped at 16/18 client-issue tests: it caught the empty unit described above. After the fix, everything was run again from the start, and nothing had to be repeated.

## Live staging, 25 Dec 2026

Signed in as Owner on https://bns-ops.vercel.app; only synthetic records were used. Screenshots are in `live/`.

| Check | Result | Screenshot |
|---|---|---|
| Render and Vercel on the new version, `/health` | UP, database CONNECTED; migration applied | |
| Order that is not ready | Says "Confirm this order…" with a link | `owner-01` |
| Invoice from Invoices | INV-2026-0003, order 6f2e3994, ₹235 | `owner-02` |
| Invoice from the order page | INV-2026-0004, order 0bf930bf, ₹235 | `owner-03`, `owner-04` |
| PENDING payment with amount 0 | Saved, order c69282c8 | `owner-05` |
| Demo bulk batch BULK-HO-26 | Reason shown; pointed at Hair Oil; 60 g added with **Add packet size**; packed 10 × 60 g and 20 × 45 g; 3,500 g left | `owner-06` to `owner-09` |
| Child batches in Stock | BULK-HO-26/HAIR-OIL-60 (10) and /HAIR-OIL-45 (20) | `owner-10` |
| Batch uses 2 kg coconut oil | On hand 25 → 23 kg | `owner-11`, `owner-12` |
| Excel import | 5 sample arrivals imported | |
| Add material, Receive | Shea butter added, 4 kg received, on hand 4 kg | `owner-12` |
| Receipts → Download Excel | Download started. The file's contents are checked by test C17, not opened here | `owner-13` |
| Business details | Sample name, address, phone and email saved; GSTIN left empty | `owner-14` |
| Website font | Merriweather Sans on every page checked at 390, 834 and 1440, bag/checkout included; no page overflow | `shop-*`, `font/` |
| Demo website order | CD559F4C, paid with the demo payment | `live-order-390.png` |

The website has no separate cart page: the bag is part of `/checkout`.

**Staging data:** no reseed. The sample data was added through the screens, so **no login and no Vercel value changed**. Two customers and one Indigo bulk batch that are not from the sample data were left alone.

**Known small thing:** in Activity, the filter shows the technical name "RawMaterialReceipt".

## Correction: website font (after the first deploy)

The first live check missed the phone Filter and Sort sheets: `.bx-sheet` still asked for the removed Geist font, so they showed the device's own font. Fixed in `39309c6`:

- `.bx-sheet` uses the website font. The shared theme no longer names any font; OPS sets its own, unchanged, in `apps/web/src/app/globals.css`.
- The tagline in the share image (`og.png`) was in Segoe UI; it is now Merriweather Sans. The logo is unchanged.
- Test E50 (`apps/shop/e2e/fonts.mjs`) fails if the built CSS names an old font, or if any text on any page, sheet or dialog is not Merriweather Sans or is cut, at 390 and 1440. It failed on the live site before the fix.

Screenshots of the fixed build: `font-fix/`. `apps/shop/e2e/design.mjs` still names the old fonts on purpose: it only redraws the old approved mock-up for comparison and is not part of the website.
