# TASK-20 · Impact of the requested changes (meeting notes, not yet confirmed by the client)

Code base: `task/19-ui-ux` (`92a08ae`). Sizes: **S** < 2 h · **M** ½–1 day · **L** > 1 day. "Built default" = what we would build before the client confirms.

---

## C1 · About the company + About the founder
**What exists today**
- `/about` (TASK-19): `apps/shop/src/app/about/page.tsx`. A leaf-700 hero (title + intro), then three text cards ("Our story", "How we make it", "Where to find us"), then "Shop the range →".
- All text comes from `about` in `apps/shop/content/shop.config.ts`, as placeholders: `[From Bhini: one line on who we are]`, `[From Bhini: brand story]`, `[From Bhini: how the products are made]`.
- "About Us" is in the header menu, the phone tab bar (About) and the footer. Tests: E31 (menu), E33 (page heading).
- No founder section, no photo support (the shop shows illustrations only, D70).

**What must change**
- UI: rename to "Our Story" (menu label "About Us" can stay, or become "Our Story"); add a "Meet the founder" section with `id="founder"` (photo, name, role, short bio, a pull quote). Remove "Where to find us" (C4: no market talk on the website).
- Config: `about.founder = { name, role, photo, bio[], quote }`; the photo goes in `apps/shop/public/` (next/image, given width and height). Placeholder: an illustrated tile (no stock photo of a person).
- API, DB: none. Tests: E33 extended (founder anchor, heading, alt text), axe already covers the page. Docs: USER_GUIDE Part 3, D80 list.

**Size** S (2 h with the placeholder; +30 min when the photo arrives). **Risk** low: one page and config. **BRD** in scope (8.1 simple website; 13 lists "policy content" and photos as client inputs).
**Needs from Amrita** brand story, founder name and role, bio (80–120 words), quote, a photo (≥ 1200 px, permission to publish).
**Recommended** one "Our Story" page, story first, then "Meet the founder" at `/about#founder`; the footer and menu link to `/about`, and a small "Meet the founder →" link points at the anchor.

---

## C2 · Customer reviews side panel (website) managed by the Owner (OPS)
**What exists today**
- Website: the fixed "Reviews" tab (TASK-19, `FloatingDock` in `apps/shop/src/components/chrome.tsx`) links to `/policies/testimonials`, which shows three placeholder quotes from `testimonials[]` in config, plus a "Review us on Google" link (D79).
- OPS: nothing. No `Review` model, no reviews endpoint.
- Roles: only two, `ADMIN` (shown as Owner) and `EMPLOYEE` (Staff). The website's service account is an `EMPLOYEE` (D66).

**What must change**
- DB (additive migration): `Review { id, displayName (≤ 60), productId? → Product, rating 1–5, text (≤ 600), reviewDate, isVisible bool default true, createdById, updatedById, createdAt, updatedAt }`, indexes on `isVisible, reviewDate`. Audit-log writes like other Owner changes.
- API: new `reviews` module. `POST/PATCH/DELETE /reviews` Owner only (`@Roles(ADMIN)`); `GET /reviews` Owner (all, filters); `GET /reviews/public` for any signed-in user, returning **visible reviews only** with the product name, and the average and count. The shop reads it through its existing service account (no public, unauthenticated API).
- Shop: `getReviews()` in `lib/server/app.ts` (cached like the catalogue); the Reviews tab opens a **side panel** on desktop and tablet, a **bottom sheet** on phones (same `dialog` pattern as the Filter sheet): average stars, count, then cards (first name or initials, product, stars, text, date). `/policies/testimonials` becomes the full list (keeps a shareable URL).
- OPS: `/reviews` screen in the Owner group (nav `ownerOnly`): table, add / edit form (product picker from Product Master, optional), show / hide switch, delete with confirmation, and (with C5) "Download template / Upload .xlsx".
- Tests: API e2e (Owner 201, Staff 403 on writes, public returns visible only, 1–5 validation, delete); shop e2e (panel opens, sheet on 390, average maths, hidden review never shown, keyboard and axe); OPS sweep adds `/reviews`.
- Docs: BRD trace note, USER_GUIDE (Owner: reviews), DEMO.

**Size** L (about 1½–2 days: ½ API + migration + tests, ½ OPS screen, ½ website panel, +½ with the Excel upload).
**Risk** medium-low: additive model and module; nothing existing reads it. The shop panel must not cover content or controls (same overlap rules as TASK-19 E32).
**BRD position** **against an exclusion.** BRD 8.2 excludes "Google Reviews, third-party review widgets or external review API integrations unless separately approved", and 18 lists review integrations as future work. These are **curated reviews typed in by the Owner**, not customer-submitted reviews or a widget, which arguably sits outside that wording, but showing star ratings is new scope. **Needs the client's and Parth's written OK** (change of scope), and Amrita's confirmation that the reviews are genuine and the customers agreed to be quoted.
**Needs** the starting set of reviews (name as shown, product, stars, text, date), consent from those customers, whether to show the product on each review.
**Recommended** build the model and screens as above with **no seed reviews** (the panel shows "Reviews coming soon" until the Owner adds the first). Keep the Google "Review us" link.

---

## C3 · Footer contact button and email subscription
**What exists today**
- Contact details: `contact` in shop config (phone, email, address, mapUrl; placeholders). They appear in the footer "Contact" column and on `/contact`. No modal.
- Subscriptions: nothing (no table, no endpoint, no OPS list).

**What must change, contact button** a "Contact us" button in the footer that opens a small dialog (email as `mailto:`, phone as `tel:`, address, WhatsApp, map link), reusing `SocialLinks`. Source: config now; Settings later (the API already stores business phone, email and address in `app_settings` for invoices, so a later step can read those through the bridge). **Size S.**

**What must change, subscribe**
- DB (additive): `Subscriber { id, email (unique, lower-cased), consentText, consentAt, source ("website-footer"), unsubscribedAt?, createdAt }`.
- API: `POST /subscribers` (any signed-in user, so the shop's service account can call it; duplicate = 200 "already subscribed", no error that reveals who is on the list); `GET /subscribers` and `GET /subscribers/export?format=csv|xlsx` Owner only; `PATCH /subscribers/:id` (mark unsubscribed) Owner only.
- Shop: footer form (email + "Subscribe" + one consent line); bridge route `/api/subscribe` with the existing `guarded()` (same-origin, 5 a minute per address, body limit) and email validation; success "Thanks, you're on the list."
- OPS: Owner screen "Subscribers" (count, list, export CSV / XLSX, mark unsubscribed).
- Consent text (built default): *"Send me Bhini Naturals news about new products, offers and market days. I can unsubscribe at any time by replying 'unsubscribe' or writing to [email]."* (Drop "market days" if C4 removes all market talk.) Stored with each signup.
- Privacy policy: add "If you subscribe, we keep your email to send news; we don't share it; ask us to remove it at any time."
- **No emails are sent by the system** (sending is out of scope). The Owner exports the list into whatever mail tool she uses, and removes people who unsubscribe.
- Tests: API e2e (duplicate, case, Staff can add but not list, export columns), shop e2e (form, validation, rate limit 429, consent stored), axe.

**Size** M (1 day). **Risk** low (additive); personal data handled: emails only, Owner-only list, no logs of the address (the TASK-18 log masking covers query strings; the POST body is not logged).
**BRD position** change of scope: the BRD has no newsletter; it excludes WhatsApp automation, not email lists. Needs Parth's OK and a privacy-policy line approved by Amrita.
**Needs** consent wording, who receives unsubscribe requests (which email), whether market days may be mentioned (C4).
**Recommended** build the contact dialog now (S); build subscriptions after the OK, with the default consent text.

---

## C4 · Remove all farmers-market information from the website
**Every place in `apps/shop` that mentions or fetches market data**

| Where | What |
|---|---|
| `src/app/(home)/page.tsx` | fetches `upcomingMarkets()`; hero button "Market days" (`#market`); "Next market" bento tile (date, venue); the `#market` section ("Farmers market", "Smell it. Try it. Take it home.", "Our stall is out most weekends…", `MarketRows`) |
| `src/app/contact/page.tsx` | fetches `upcomingMarkets()`; "Meet us at the market" card; metadata "the next farmers market days" |
| `src/components/markets.tsx` | `MarketRows` (date tile, venue, timing) |
| `src/lib/server/app.ts` | `marketDays` cache, `getMarketDays()`, `upcomingMarkets()` (also used by billing) |
| `content/shop.config.ts` | promo line "Meet us at the farmers market this Sunday"; `site.marketTiming`; about section "Where to find us … farmers markets"; FAQ "Where can I buy in person? … farmers markets"; `delivery.notServed` "Meet us at the farmers market." |
| Header comment in config | "market days … come from OPS" (comment only) |
| Billing (staff) | `src/components/billing.tsx` (market picker, venue, "Locked", "Sales start when today's market day is locked…"), `src/app/api/staff/market/*`, `src/lib/server/staff.ts` (`pickMarket`, `toStallLines`), `staff/login`, the "Staff sign in" links in the footer and on `/account`, "Open staff system" (TASK-19) |
| SEO | no market page in the sitemap; `robots.ts` disallows `/staff`; OG text has no market words |
| Tests | shop e2e E01 (3 market rows, next-market tile), E14–E20 and E30 (billing), E33 (contact market rows), M5 in `market.e2e.mjs` (billing tile on the website), `walkthrough.mjs` step 8, unit tests for `pickMarket` and walk-in parsing in `test/bridge.test.ts` |
| Docs | DEMO.md (walkthrough steps 8–9, Extra), USER_GUIDE Part 4 (market billing on the shop), UAT "Market billing on the shop", RUNBOOK §14 (`SHOP_OPS_WEB_URL`) |

**Staff billing on the website** It is market-related and shows market prices to anyone who reaches `/staff/login` (the page itself is public; the tiles need a staff login). OPS already has the same billing pad on **Farmers Market** (`BillingPad`, TASK-15), which works on phones and tablets, so the stall loses nothing.
**Recommended default:** remove billing from the website entirely: delete `/staff/login`, `api/staff/*`, `billing.tsx`, `staff-login.tsx`, the staff cookie, `SHOP_OPS_WEB_URL`, and the "Staff sign in" links; the website then never calls market endpoints (`/farmer-market/*` disappears from the bridge, and the service account no longer needs market reads). Staff sell from OPS → Farmers Market. Redirect `/staff/login` to `/` (or 404) so old bookmarks don't break.
**What must change** UI copy and sections above; remove the market fetches; replace the home "Next market" tile and section with non-market content (e.g. "Best-before on every pack" stays, add "Handmade in small batches" or a bestseller strip); replace the market FAQ and About lines; tests rewritten (E01, E33; billing tests move to OPS: the OPS BillingPad already has its own checks from TASK-15, the market.e2e M5 step becomes an OPS billing sale); docs.
**Size** M (1 day: ½ day content and code, ½ day tests and docs). **Risk** medium: it deletes TASK-17/19 code and ~10 e2e tests; staff who learned website billing must switch to OPS (training note). No data risk.
**BRD position** in scope: the BRD's website is "stock-aware ordering", not market sales. Removing billing from the website does not remove a BRD line (10.4-9 fast staff entry is met by OPS billing).
**Needs** Amrita to confirm "nothing about the market on the website" (including that customers no longer see where to meet her), and that staff will bill in OPS.
**Recommended** do it together with C6 (the website price must never show the market price).

---

## C5 · Excel templates for import and export
**Imports and exports today:** see INVENTORY.md §3. In short: the only upload in OPS is **opening stock (CSV only, text pasted as JSON, up to 500 000 characters, CSV template download)**; customer history and pre-order imports read `.xlsx` but only through a server command (`import:history`); there is no product import. Exports: 16 report types in Reports (CSV; 7 also as `.xlsx`), plus CSV buttons on Dashboard, Orders, Invoices, Dispatch, Dues, Activity summary, Market product totals and Day-close. Prints are HTML; the invoice is a PDF.

**Excel library** `exceljs ^4.4.0` is already a dependency of the API (used by `reports/utils/excel.util.ts` for the 7 Excel exports, and by the history and pre-order importers). No new package needed. The web app does not parse files itself (it sends text to the API), which keeps parsing in one place.

**What must change**
- One shared server helper: `buildTemplate(sheetSpec)` (headers, one example row, data-validation lists from live data, e.g. SKUs, categories, payment modes; a "How to fill" sheet; frozen header row; column widths) and `readUpload(buffer, spec)` (accepts `.xlsx` and `.csv`, returns rows and per-row, per-column errors in plain words: "Row 7, column 'expiry_date': use a date like 2027-03-31").
- Upload transport: switch from "CSV text in JSON" to `multipart/form-data` with a size limit (2 MB) and type check (`.xlsx`, `.csv`); keep the old JSON route for one release.
- Imports to cover: opening stock (exists), products (new, see C6 columns), customers (new; today only the history command), pre-orders (move the command's parser behind an Owner upload on the market day), reviews (C2).
- Exports: add `.xlsx` to every report and every CSV button (same rows; CSV stays). Header names readable ("Batch number", not `batch_number`) in the Excel version.
- Tests: unit tests for the helper (formats, validation lists, error wording); e2e per import (template round-trip: download → fill → upload → preview → confirm); a check that every CSV export has an `.xlsx` twin with equal row counts.

**Size** L (about 2½–3 days: 1 day helper + opening stock + product import, ½ day customers and pre-orders, 1 day exports, ½ day tests). Can be split: P4a templates + uploads, P4b exports.
**Risk** medium: the opening-stock import is the go-live data path (`docs/GO_LIVE_DATA_LOAD.md`); changing its transport must keep the dry-run / confirm / idempotent behaviour and its tests (T13D D3, D4).
**BRD position** in scope (10.12 "Excel/CSV where applicable"; 13 data migration).
**Needs** Amrita: which imports she will really use; Parth: the upload size limit and whether the old CSV route can be removed after go-live.
**Recommended** start with the opening-stock and product templates (they unblock go-live and C6), then exports.

---

## C6 · Three price categories in Product Master (Vendor, Farmers Market, Website)
**Every place a price is read or written today (`Product.sellingPrice`, one number)**

| Area | Today | File |
|---|---|---|
| Product Master | create / edit `sellingPrice` (Owner); price change audited (T04 A1) | `products/*`, `apps/web/src/app/products/page.tsx` |
| Orders (DIRECT, WEBSITE) | unit price copied from `sellingPrice` into `OrderItem.unitPrice` at creation; client prices refused (T07 E2) | `orders/repositories/order.repository.ts:82` |
| Order types | only `DIRECT` and `WEBSITE` (no vendor / B2B type) | `schema.prisma` `enum OrderType` |
| Market walk-in billing | total = quantity × **current** `sellingPrice`; the sale lines (`Sale`) store **no price**; pending amount stored | `farmer-market.repository.ts:410-420`, OPS `ops-billing.ts`, shop `staff.ts` |
| Market pre-orders | `FarmerMarketOrderItem` has no price | schema |
| Invoices / PDF | read `OrderItem.unitPrice` (historic price kept) | `invoice-pdf.service.ts:227` |
| Payments / dues | order dues from `Order` totals (from unit prices); market dues from `Sale.pendingAmount` | `payment/*` |
| Reports | Products report shows `sellingPrice`; **sales and market reports value past market sales at today's `sellingPrice`** | `reports.repository.ts` (5 places), `reports-export.service.ts` |
| Dashboard | dues and counts (no price list) | `apps/web/src/app/page.tsx` |
| Shop catalogue | `sellingPrice` → card, product page, bag, checkout; 0 = not sold (D71) | `apps/shop/src/lib/catalogue.ts`, `price-guard.ts` |
| Product import | none (C5) | — |
| Demo seed and tests | `sellingPrice` in `scripts/demo/seed.mjs`, `prisma/seed.ts` (104 provisional), ~20 spec files | |

**Confirmed:** website and direct orders keep their historic price (`OrderItem.unitPrice`). **Not kept:** market sales: changing a price today silently changes the value of past market sales in reports. This must be fixed as part of C6.

**Proposed schema** three explicit columns (simpler to read, validate, import and show than a price table, and there are exactly three channels):
- `Product.priceVendor`, `Product.priceMarket`, `Product.priceWebsite` (`Decimal(10,2)`, not null).
- Keep `sellingPrice` for one release as a read-only alias of `priceWebsite` (no code reads it after the change), then drop it.
- `Sale.unitPrice Decimal(10,2)` (new, nullable for old rows) and `FarmerMarketOrderItem.unitPrice` (nullable), filled at sale time.
- A new `OrderType` value `VENDOR` (for vendor / B2B orders), if Amrita confirms vendors order through OPS.
- Migration and backfill: one migration adds the columns with `sellingPrice` copied into all three; backfills `Sale.unitPrice` from the then-current `sellingPrice` (marked as an estimate in a note, since old prices aren't recorded). Rehearse on a copy of the live database (`docs/GO_LIVE_DATA_LOAD.md` rule), never on `bhini_naturals` directly.

**Which price each flow uses**
| Flow | Price |
|---|---|
| Website catalogue, bag, checkout, WEBSITE orders | Website |
| Market walk-ins, market pre-orders, billing tiles | Farmers Market |
| DIRECT orders | Farmers Market by default, with a per-order "price list" choice (Website / Market / Vendor), Owner only for Vendor |
| VENDOR orders (new) | Vendor |
| Invoices, dues, reports | the unit price stored on each line (never the current list price) |
| Website shows | Website price only; never the market or vendor price (C4) |

**OPS UI** Product Master form and table: three price fields side by side ("Vendor ₹", "Market ₹", "Website ₹"), each required, 0 = "not sold in this channel" (website keeps D71: 0 = hidden). Price changes audited per channel. Products report and export: three columns.
**Import template columns (C5)** `sku, product_name, variant_or_size, category, price_vendor, price_market, price_website, pack_weight_value, pack_weight_unit, website (yes/no), active (yes/no)` with validation lists for category, unit and yes/no.
**Tests** API: product CRUD with three prices, each order type picks its price, walk-in stores `unitPrice`, reports use stored prices (a price change after a sale leaves the report unchanged), migration backfill test on a disposable DB; shop: catalogue shows the website price; OPS: billing tiles show the market price; demo seed and ~20 specs updated.
**Size** **L, about 3–4 days** (1 day schema + migration + backfill + API, ½ day orders / walk-ins / reports, ½ day OPS screens, ½ day shop, 1 day tests, seed and docs). The biggest change; it touches the order, market, report and website flows at once.
**Risk** **high**: money. A wrong price channel bills customers wrongly; the migration touches the live product table (needs the rehearsal and a backup); every existing test fixture changes. Mitigation: do it alone (P5), behind the full regression, with the backfill rehearsed and the go-live data load re-run.
**BRD position** change of scope: BRD 10.2 asks for "selling price" (one). Three channels is new; needs Amrita's and Parth's OK.
**Needs from Amrita** the three prices for every product (or a rule, e.g. vendor = market − 20%), which order types exist for vendors, whether direct orders use market or website price; **from Parth** the migration window on the live database.
**Recommended** don't start before the price list arrives; build the schema with the backfill (all three = today's price) so nothing changes until real prices are entered.

---

## C7 · Anything else not built or not working
See INVENTORY.md §4 (crawler findings) and AUDIT.md §3. Summary of gaps carried over:

| Item | Size | Who / note |
|---|---|---|
| TASK-19 not merged or pushed to `in-progress`; final reruns (market e2e at c6dd61c, crawler) and REPORT.md not done | S | close-out (P1) |
| Customer on a market gift (D83) | M (½ day, API field + migration column) | Parth OK |
| Edit / cancel a pre-order (D84) | M (1 day) | Parth OK |
| Unpaid website orders hold stock with no expiry (D62/D76) | M (½ day) | Amrita: how long |
| Market sales value at today's price in reports (found here) | part of C6 | fix with C6 |
| Online card / netbanking recorded as HDFC (D60/D67) | M (½ day + migration) | Amrita + Parth |
| Delivery area mismatch D63 vs D69 | S | Amrita |
| Delivery charge can't be stored (D74) | L (1 day) | Amrita + Parth |
| Website service account has the full Staff role (D66) | L (1 day) | Parth |
| K1 401 in the OPS console on reload (D85) | S–M | after go-live |
| Pre-order and history imports only as a server command | part of C5 | |
| Not tried on a real phone, tablet or printer | S | Guru |
