# TASK-21 report: website content, sale price on market sales, Excel (1 Dec 2026)

Brief: `TASK-21_Website_Excel_SalePrice.md`. Everything was built from meeting notes the client has not confirmed yet: defaults and placeholders only, recorded as D86–D92. Synthetic data only; `bhini_naturals` was never touched (disposable `bhini_t*` databases and `bhini_demo` only).

## 1. Done per work package, with the pushed hashes

| WP | State | Branch (pushed) | Merged into `in-progress` |
|---|---|---|---|
| A Close TASK-19 | Done | `task/19-ui-ux` `7c0943e`, `task/20-audit` `5470b94` | `d7f40d9`, `5597b2b` (pushed: `in-progress` = `5597b2b`) |
| B Website: Our Story, Contact us, no market or billing | Done | `task/21b-website` `3826631` | `b67a080` |
| C Unit price kept on every market sale | Done | `task/21c-sale-price` `59dc370` | `5f13215` (pushed: `in-progress` = `5f13215`) |
| D Excel templates, uploads and `.xlsx` exports | Done | `task/21d-excel` `e33156b` | `4a47dbc` |
| E Regression, demo, report | Done | `in-progress` | final hash: see §1a |

### 1a. Final push
`in-progress` final: the commit that adds this report (`git log -1 in-progress`; code identical to the tested `4a47dbc` except `apps/shop/e2e/walkthrough.mjs`, rerun 10/10 on the demo). Check: `git rev-parse in-progress`, `git rev-parse origin/in-progress`, `git ls-remote origin in-progress`: checked identical after the push (hash in the closing message).

## 2. What changed

### WP-B Website (C1, C3 contact, C4)
- **Our Story** (`/about`, D87, D88): brand story blocks, then **Meet the founder** (`#founder`): photo (a logo illustration until a real photo), name, role, bio, quote. All from `about.story` / `about.founder` in `apps/shop/content/shop.config.ts`, `[From Bhini: …]` placeholders. Menu, phone tab bar and footer say **Our Story**. Home's story tile and the footer link to `/about#founder`.
- **Contact us** (D89): a footer button on every page opens a native modal dialog (focus kept inside, Esc and backdrop close, focus returns), a bottom sheet on phones: email, phone, address with **Copy**, and Write (`mailto:`), Call (`tel:`) and Map links. Links appear only for real values, so the placeholders show none (except the example map link). No subscription form (P3).
- **No farmers market on the website** (D86): market section, "Next market" tile, market FAQ and promo line, Contact market days, config keys and the bridge's `farmer-market` calls removed. **Website billing removed**: staff login, `/api/staff/*`, billing and market components, staff cookie, role switch, "Staff sign in" and "Open staff system". `/staff*` redirects (307) to the OPS sign-in (`SHOP_OPS_WEB_URL`) or home. Staff sell only in OPS → Farmers Market (BillingPad). The shop's service account no longer calls any market endpoint; it stays role Staff (OPS has no narrower fixed role, noted in D86).
- Bug found by the new tests and fixed: the Contact dialog sat in the top-left corner on desktop (a global margin reset); `3826631`.

| | Before (TASK-20 audit) | After |
|---|---|---|
| Home | `verification/TASK-20/screens/customer-1440-home.jpg`, `customer-390-home.jpg` (market tile, market days) | `screens/home-1440.png`, `screens/home-390.png` (story tile, no market) |
| Our Story / founder | `verification/TASK-20/screens/customer-1440-about.jpg` | `screens/our-story-1440.png`, `screens/our-story-390.png`, `screens/founder-1440.png`, `screens/founder-390.png` |
| Contact | `verification/TASK-20/screens/customer-1440-contact.jpg` (market days) | `screens/contact-dialog-1440.png` (centred), `screens/contact-dialog-390.png` (bottom sheet) |
| Billing on the website | `verification/TASK-20/screens/billing-1440-home.jpg` | gone; selling in OPS: `demo/18-ops-billing.png`, `demo/20-ops-billing-done.png` |

### WP-C Unit price on market sales (TASK-20 top risk, D90)
- Migration 25 `20261130000000_sale_unit_price`: `sales.unitPrice` and `farmer_market_order_items.unitPrice`, `Decimal(10,2)`, nullable (additive). Backfill: order-linked sales from their order item (exact); market sales and market order lines from the product's price at migration time (D90).
- Write path: walk-in, pre-order line, pre-order import, `POST /sales` store the price at sale time; packing sales copy their order item's price. Gifts and samples stay unvalued stock movements, as today; market dues still come from the stored pending amount.
- Read path (stored price; today's product price only if a row has none), every place changed:
  - `reports/owner-reports.ts`: Sales by Product `marketValue` (+ note), Customer History `marketValue`, Daily Business Summary `soldValue` per market.
  - `reports.controller.ts`: CSVs of those three (new last columns "Market Value", "Sold value (stored prices)").
  - `reports-print.service.ts`: Daily Business Summary print, "Sold value" column.
  - `reports-export.service.ts`: sales CSV and Excel, new last columns "Unit Price", "Line Value".
  - OPS Reports page: Sales by Product description.
- `pnpm --filter api check:sale-price`: read-only counts and totals before/after the migration (RUNBOOK §13a).

### WP-D Excel (C5, D91, D92)
- One helper (`apps/api/src/excel/sheet.ts`, `exceljs`, nothing new installed): templates with required columns marked `*`, a grey italic example row the parser skips, drop-down lists (SKUs, categories, units, approval, Yes/No), frozen header, widths, a **How to fill** sheet; uploads `.xlsx` or `.csv`, blank rows skipped, values trimmed, numbers, dates (`2027-03-31`, `31/03/2027`, Excel dates) and Yes/No converted; problems as "Row 7, Quantity: must be a whole number above 0", shown as a table and downloadable as `.xlsx`; limit 5 MB / 5,000 rows (`IMPORT_MAX_BYTES`, `IMPORT_MAX_ROWS`).
- Imports (dry run → confirm; the same file again adds nothing): **Products** (Owner, by SKU, Product Master rules, one price), **Opening stock** (Owner, the TASK-13 rules; the CSV screen and route stay), **Customers** (Owner and Staff, by phone), **Pre-orders** (Owner and Staff, for a DRAFT market day). Routes: `GET /imports/:kind/template`, `POST /imports/:kind` (multipart), `POST /imports/errors`.
- Exports: every CSV export in OPS also answers as `.xlsx` (same columns and rows, Indian number grouping, dates dd-mm-yyyy, times in IST, frozen header; codes, phones and batch numbers stay text). OPS shows **Download Excel (.xlsx)** first and **CSV** second on Reports, Dashboard, Orders, Invoices, Dispatch, Dues, Activity summary, market Product totals, Day-close and the market day sheet.
- OPS screen **Make → Excel imports** with "1 Download template → 2 Fill it in → 3 Upload", counts New / Updated / No change / Problems; links from Products, Customers and the CSV opening-stock screen.
- Screens: `screens/import-1-steps-1440.png`, `screens/import-2-dry-run-1440.png`, `screens/import-3-imported-1440.png`, `screens/import-steps-390.png`, `screens/reports-excel-button-1440.png`; the files used: `screens/products-template.xlsx`, `screens/products-filled.xlsx`.

### WP-E
- Demo: `stop` → `reset` → `start` on the final build; the rehearsal walkthrough (`apps/shop/e2e/walkthrough.mjs`, step 8 now sells in OPS Farmers Market) passed 10/10 with no console errors (`demo/walkthrough.txt`, `demo/walkthrough.webm`, 27 screenshots). Then reset again; the demo is left running and clean (shop 5100, OPS 5000, API 4000 on `bhini_demo`).
- Demo seed: no change was needed. The founder placeholder comes from the shop config, the Excel templates are generated live from OPS data, and the weekend market days are DRAFT, so pre-orders can be imported in the demo. `demo.ps1 start -Build` now regenerates the Prisma client first (needed after migration 25). DEMO.md: selling in OPS, plus an "Excel instead of CSV" extra.
- The walkthrough still looked for the TASK-19 tab "Categories"; fixed to "Shop".

## 3. Test numbers

| | Market e2e | Crawler (visits / clicks / links / findings) | Shop unit | Shop e2e | OPS sweep vs baseline | API e2e suites | API unit | Typecheck, lint, palette, builds |
|---|---|---|---|---|---|---|---|---|
| A (`92a08ae`) | 7/7 | 186 / 840 / 81 / 0 | 43/43 | 33/33 | 120 views, 0 diff, 0 problems | 18/18 (141 tests) | 229 | all 0 |
| B (`69945bb`, e2e rerun `3826631`) | 7/7 | 180 / 733 / 81 / 0 | 37/37 | 29/31 → 31/31 after the fix | 120, 0, 0 | 18/18 | 229 | all 0 |
| C (`59dc370`) | 7/7 | 180 / 733 / 81 / 0 | 37/37 | 31/31 | 120, 0, 0 | 19/19 (+ task21c 3/3) | 229 | all 0 |
| D (`9a88a1b`, fix `e33156b`) | 7/7 | 180 / 759 / 85 / 0 | 37/37 | 31/31 | 120, 0, 0 | 20/20 (+ task21d 6/6) | 234 | API typecheck 1 → 0 after `e33156b` (a test type); rest 0 |
| **Final `in-progress` (`4a47dbc`)** | 7/7 | 180 / 759 / 85 / 0 | 37/37 | 31/31 | 120, 0, 0 | 20/20 (150 tests) | 234 | all 0 |

Shop e2e is 31 tests now: billing tests E14–E17, E19, E20 were removed with the billing; E34 (no market words in the text or HTML of 19 routes; no allow-list needed), E35 (Our Story), E36 (Contact dialog: open, copy, Map, Esc, backdrop, focus, bottom sheet), E37 (`/staff*` redirect, `/api/staff/*` 404) were added; axe runs now include the Contact dialog. Shop unit 37 (staff/billing unit tests removed, `contactRows` tests added). The sweep's raw "FAIL" is the known K1 401 on a full reload (D85); compared with the TASK-18 baseline every measured check is equal. Logs: `C:\temp\bhini-t18\chain21{a,b,c,d,e}.log`, `regress21*/summary.txt`.

## 4. Migrations and live deploy
- **Migration 25** `20261130000000_sale_unit_price` (additive, nullable, with a backfill of existing rows).
- Tested on a fresh database (`bhini_t21c_e2e`, all 25 migrations, then task21c) and on a database already at migration 24 with sales in it (`migration/README.md`, `before.json`, `after.json`): every count and total equal, no line left without a price, the order-linked sale kept its order price (₹150, not today's ₹200).
- Live steps: RUNBOOK §13 (check, backup, stop writes, `prisma migrate deploy`, verify, roll back by restoring into a new database) and the new **§13a** rehearsal: restore a backup into a new database, `check:sale-price` before, migrate the copy, `check:sale-price` after, compare, then the live run. `scripts/deploy.sh` already runs `prisma generate`; the demo build now does too.

## 5. New decisions (DECISIONS_PENDING, "Built default (TASK-21), from meeting notes, awaiting confirmation")
- **D86** No market information or billing on the website; service-account note.
- **D87** One "Our Story" page with the founder section.
- **D88** Menu label "Our Story" (no `/about-us` existed, so no redirect).
- **D89** Contact us dialog; links only for real values.
- **D90** Historical market lines backfilled with the price at migration time.
- **D91** Excel imports: limits, matching, who.
- **D92** Excel exports: same rows as CSV, formats, older `/excel` endpoints kept.

## 6. Content still needed from Amrita
- Founder: name, role, an 80–120-word bio, a short quote, and a photo.
- Our Story text: one line on who Bhini is, the brand story, how the products are made.
- Contact details: email, phone, address and the real map link (the dialog then shows Write, Call and Map).
- Still open from D80: social and review links, WhatsApp number, FAQs, testimonials, policies.

## 7. What's next
- **P3** reviews and email subscribers, after the scope OK (the footer keeps room for the sign-up).
- **P5** three prices (vendor, market, website), after answers to Q2–Q6; the stored unit price from WP-C is the base for it.
- **P6** fixes from the audit backlog (including D83 customer on a gift, D84 edit or cancel a pre-order, K1 401).
