# Decisions pending (TASK-01 to TASK-15)

Every open business (Amrita) or technical (Parth) question raised in the task reports, with what the code does today.
Nothing here blocks the code from running; each row changes behaviour only once decided.

| ID | Question | Module | Current default in code | Who |
| --- | --- | --- | --- | --- |
| D01 | Approve the real Product Master (names, sizes, prices, website flags). | Products | Seed loads 104 PROVISIONAL products (76 active, website off). | Amrita |
| D02 | Detailed Staff permission matrix (what Staff may do per module). | All | Owner/Staff split as built in TASK-01–11; Staff blocked from users, reports and exports, reopening a locked market day and lowering payments. | Amrita |
| D03 | Customer matching rule: same phone + same/prefix name auto-links; same phone + different name = separate customer flagged; name only = manual merge. Confirm. | Customers | As stated. | Amrita |
| D04 | Historical PENDING/UNKNOWN amounts: validate before they count as dues. | Customers / history import | Shown as unverified, never as dues. | Amrita |
| D05 | Historical import Phase B: product matching of old order lines and the real import into the live database. | History import | Not run on the live database. | Amrita |
| D06 | Receipt-book: very large amounts — real sales, money movements or typos; exclude from customer history? | History import | Imported to test databases only, flagged. | Amrita |
| D07 | Receipt-book: receipt numbers used more than once — parallel books, or one group sale? | History import | Kept as separate receipts, flagged. | Amrita |
| D08 | Receipt-book: meaning of highlighted cells (unpaid, cancelled, gift, corrected). | History import | Imported, flagged as highlighted. | Amrita |
| D09 | Receipt-book: channel labels (Nilaya, blank, other labels) — which count as Bhini customer purchases? | History import | All imported with the label kept. | Amrita |
| D10 | Receipt-book: confirm the 2016–2017 tabs hold nothing to import. | History import | Nothing imported from them. | Amrita |
| D11 | Receipt-book: impossible dates and blank names — correct or leave flagged? | History import | Left flagged. | Amrita |
| D12 | Receipt-book: name-only customer links acceptable, or collect phone numbers for the biggest customers first? | History import | Exact-name link; customers created without phone. | Amrita |
| D13 | Market sheet rows marked not paid — still owed or settled outside the system? | History import | Not counted as dues. | Amrita |
| D14 | Market venues: fixed list or free text? Old market days show "Unspecified". | Farmers market | Free text; Owner can edit the venue. | Amrita |
| D15 | Closing a market day with unaccounted stock: Owner note enough, or automatic return? | Farmers market | Owner closes with a note; flagged on the dashboard. | Amrita |
| D16 | Pre-order form products that match no product: add a mapping? | Farmers market | Reported and skipped. | Amrita |
| D17 | Pending walk-in with no phone is named "Walk-in" (or "Walk-in <last 4>"): enough to collect later? | Farmers market | As stated. | Amrita |
| D18 | When does stock leave / is it reserved? | Orders / e-commerce | **Built default — awaiting confirmation (TASK-13 WP-A):** stock leaves at packing; availability = saleable stock − unpacked open orders (no reservation table); WEBSITE orders beyond available refused (409); DIRECT orders allowed with a warning. | Amrita + Parth |
| D19 | Should cancelling an order put stock back? | Orders | **Built default — awaiting confirmation (TASK-13 WP-A):** packed, not dispatched: Owner only, RETURN to the same batches; dispatched or delivered: cannot be cancelled; not packed: unchanged. | Amrita |
| D20 | Date filters use the India calendar day ("to 30 Nov" includes all of 30 Nov IST). Confirm. | Orders / reports | As stated. | Amrita |
| D21 | Website backend login: dedicated Staff user or API key? | E-commerce | Not built; contract doc says user JWT. | Parth |
| D22 | Website updates: polling `GET /orders/:id` or webhooks? | E-commerce | Polling; no webhooks. | Parth |
| D23 | Cancelled orders owe nothing even if money was taken before cancelling. Confirm; what about refunds? | Payments | Cancelled orders excluded from dues; no refunds. | Amrita |
| D24 | Market sale PARTIAL status, with total shown as "—" (market sales store no total). Enough? | Payments | As stated. | Amrita |
| D25 | Should Staff be able to correct their own payment entry the same day? | Payments | Only the Owner can lower an amount collected. | Amrita |
| D26 | Old order-linked sales that carry money owed: review them? | Payments | Ignored, not counted. | Amrita |
| D27 | Overpayments as customer credit? | Payments | Refused (no credit rules). | Amrita |
| D28 | Business details for invoices (address, phone, email, GSTIN). | Invoices | Not set. Since TASK-13 WP-D Amrita can enter them in **Settings** (no redeploy); `BUSINESS_*` env values remain a fallback. | Amrita |
| D29 | Invoice date: creation time, order date or payment date? | Invoices | Creation time. | Amrita |
| D30 | Invoices for unpaid orders (credit customers)? | Invoices | A payment must be recorded first. | Amrita |
| D31 | Track batch and quantity per packed order? | Packaging | **Resolved in TASK-13 WP-A:** each packed order records product + batch + quantity (BRD 12.1.5). | — |
| D32 | Wrong raw-material entries: add a correcting entry, or allow an Owner-only void? | Raw materials | Correct by a new entry with a note; no edit or delete. | Amrita |
| D33 | Incentive formula and rates. | Employee activity | Counts only; "not configured (awaiting Bhini approval)". | Amrita |
| D34 | What counts as activity: transfers to the market as market entries? bulk wastage? | Employee activity | Transfers count as market entries; wastage not counted. | Amrita |
| D35 | Owner of lots packed from a bulk batch: the packer or the bulk batch's creator? | Batches | The packer; the card shows creator, owner and packer separately. | Parth |
| D36 | Customer phone numbers in the market day CSV: keep or remove? | Reports | Included (same as the printed sheet); Owner only. | Amrita |
| D37 | Staff may print the day-close sheet but not download its CSV. Right split? | Reports | As stated. | Amrita |
| D38 | Staff home: next market day, pending dispatch, stock with expiry counts. Anything missing? Any ₹ for Staff? | Dashboard | As stated; no ₹ for Staff **on the Staff home screen only** (clarified by D56: billing shows prices to Staff). | Amrita |
| D39 | Staff can export the Dues tab CSV (not a Reports route). Acceptable? | Payments | Allowed for Staff. | Amrita |
| D40 | Dashboard makes 7–9 API calls; add one combined endpoint if slow on real data? | Dashboard | Existing endpoints only. | Parth |
| D41 | Hosting, domain and HTTPS (where the apps and database run). | Ops | Not decided; runbook assumes a reverse proxy terminating HTTPS. | Parth |
| D42 | `TRUST_PROXY` value behind the chosen proxy, so login limits are per real client IP. | Ops | Code ready (TASK-13 WP-E, `TRUST_PROXY` env, tested); unset until hosting is chosen, so behind a proxy all clients share one limit. | Parth |
| D43 | Off-server backup storage and retention (how many days, where). | Ops | Local `backups/`, newest 14 kept. | Parth |
| D44 | Approval to load real data (products, customers, history) into the live database. | Ops / data | Not loaded; only synthetic data used in tests. | Amrita |
| D45 | Packing all-or-nothing per order (no partial packing)? | Packaging | **Built default — awaiting confirmation (TASK-13 WP-A):** all-or-nothing per order; a product may be split across batches. | Amrita |
| D46 | Batch choice at packing | Packaging | **Built default — awaiting confirmation (TASK-13 WP-A):** Staff choose the batch; the list is sorted by expiry for display, nothing pre-selected (FEFO automation is out of scope). | Amrita |
| D47 | Extra stock definition | Farmers market | **Built default — awaiting confirmation (TASK-13 WP-B):** computed per product of a market day: extra = sent − pre-ordered (cancelled pre-orders left out), short = pre-ordered − sent; no unit-level attribution of which sold units were extra. | Amrita |
| D49 | Daily summary: how is the day's money counted? | Reports | **Built default — awaiting confirmation (TASK-13 WP-C):** order payments = the day's changes to the amount collected, replayed from the payment history (exact, by mode); market = market payment records of the day (walk-ins paid at the stall and collections of pending market sales). Limitation: a payment recorded before the TASK-08 history existed has no history and is not counted. Operational only, not accounting. | Amrita |
| D48 | Low-stock threshold | Stock / reports | **Built default — awaiting confirmation (TASK-13 WP-D):** one setting, default 10 units per batch, changed by the Owner in Settings; used by the Stock page and the Stock Attention report. | Amrita |
| D50 | Opening stock source | Stock | **Built default — awaiting confirmation (TASK-13 WP-D):** Amrita's physical count entered in the import template; the Finished Goods observation sheet (marked NOT VERIFIED, no expiry dates) is not used. Import code is ready; the data is not loaded. | Amrita |
| D51 | Token refresh limit (30/min per IP, TASK-12) with several staff on one network. The web app refreshes its token on every full page load, so staff behind one shop IP share 30 page loads a minute. Raise the limit, or keep the token across page loads? | Ops / web | 30/min per IP unchanged (found in TASK-13 WP-E verification; not changed without approval). | Parth |
| D52 | Error and "blocked / expired / sold out / cancelled" states: which colour? (The palette has no red.) | UI (TASK-15) | **Built (TASK-15 spec):** ink background with white text and an alert icon; form errors are a sand-100 box with a 2 px sand-700 border, an alert icon and an "Error:" prefix. Meaning never relies on colour alone. | Amrita |
| D53 | Text shades: the lighter palette shades fail contrast as text on light surfaces. | UI (TASK-15) | **Built:** text uses the deep shades only (ink, grey-700, sand-700, leaf-700); sand-500 and leaf-500 are fills with ink text; grey-300 only on ink. Every pair is ≥ 4.5:1. | Parth |
| D54 | OPS phone navigation: which four bottom tabs? | UI (TASK-15) | **Built:** per role. Staff: Home, Market, Packing, Stock. Owner: Dashboard, Orders, Market, Dues. Everything else under "More". Tablets get an icon rail, desktops the full sidebar. | Amrita |
| D55 | One billing screen for the market stall and the shop salesperson. | UI (TASK-15 / TASK-14) | **Built:** a shared `BillingPad` in `@bhini/ui`; OPS uses it on a LOCKED market day with the existing walk-in endpoint (no API change); the shop plugs in its own adapter. | Parth |
| D56 | May Staff see prices and the bill total in market billing? | Market billing | **Approved 2026-11-22 (TASK-15 close-out):** yes, needed to charge the customer. D38's "no ₹" stays limited to the Staff home screen. | Amrita |
| D57 | Batch choice in market billing. | Market billing | **Approved 2026-11-22 (TASK-15 close-out):** never auto-picked; each batch at the stall is its own tile showing its batch code (same rule as D46 at packing). | Amrita |
| D58 | Logo artwork. | Brand | **Superseded by D81 (TASK-19, official logo).** Was: the "h" mark is traced from the 204 px logo; the name is set in the display font. Replace with the original artwork (AI / EPS / SVG / PDF, or a PNG ≥ 1000 px) when supplied. | Amrita |

### TASK-14 decisions (e-commerce and shop billing), renumbered

TASK-13 had already used D51, so TASK-14's D51–D55 are recorded here as D59–D63. In the TASK-14 spec, read D51 → D59, D52 → D60, D53 → D61, D54 → D62, D55 → D63.

| ID | Question | Module | Current default in code | Who |
| --- | --- | --- | --- | --- |
| D59 (TASK-14 D51) | Which payment gateway? | Shop | Adapter interface + mock; implement the one Parth picks (Razorpay, Cashfree or PhonePe). | Parth |
| D60 (TASK-14 D52) | **Only OPS change:** add payment mode `ONLINE` for gateway card / netbanking payments (one enum migration + label). | Payments | Not built until approved; checkout offers UPI only until then. | Amrita + Parth |
| D61 (TASK-14 D53) | UPI QR at the market through the gateway (gateway fees apply; the BRD lists vendor charges as outside our scope). | Market billing | Built behind a setting, off until approved; Cash, Card (HDFC) and Pay later work without it. OPS shows no gateway QR (UPI is a manual confirm). | Amrita + Parth |
| D62 (TASK-14 D54) | Unpaid website order auto-cancel window. | Shop | 30 minutes. | Amrita |
| D63 (TASK-14 D55) | Delivery charges and serviceable pincodes. | Shop | None charged, all pincodes, until given. | Amrita |

### TASK-16

| ID | Question | Module | Current default in code | Who |
| --- | --- | --- | --- | --- |
| D64 | BRD 8.1 / 19 include a simple customer website (catalog + stock-aware ordering). Go live with OPS first and add the shop (TASK-14, estimated 4–6 working days plus content, gateway and domain: D59–D63) after, or wait for both? | Website | **Built default:** OPS goes live alone. The OPS side of website orders is built and tested (WEBSITE orders, stock-aware 409, payment before dispatch; `docs/ecommerce-ops-contract.md`); the customer-facing website was not built in TASK-16. **Update (TASK-17): the website is now built** (`apps/shop`, a separate app), so it can go live with OPS or later; it still needs content, photos, a gateway, a domain and its service account (D65–D77). | Amrita + Parth |

### TASK-17 (customer website)

All rows: **Built default (TASK-17), awaiting confirmation.**

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D65 | Where does the website live? | Shop | A separate Next.js app (`apps/shop`) on its own port (5100) and domain. OPS code, endpoints, roles and screens are unchanged. | Parth |
| D66 | Which OPS account does the website use? (contract OPEN-1, D21) | Shop | A user with the **Staff** role named "Website". Staff can do everything the website needs (read products, batches, availability, market days; create customers, WEBSITE orders and payments), so no Owner account is used. Salespeople bill with their own login. | Parth |
| D67 | Which OPS payment mode records online payments? | Shop / payments | UPI → `UPI`; card and netbanking → `HDFC` (the closest existing mode). D60's `ONLINE` mode would be clearer. | Amrita + Parth |
| D68 | Payment gateway (= D59–D63). | Shop | Provider setting: `demo` (no money moves, local only), `none` (order placed unpaid; the team collects; production default), gateway stubs for Razorpay and Cashfree that do nothing yet. At the stall UPI is a drawn QR placeholder plus "Payment received" (staff confirm), as in OPS. | Parth |
| D69 | Shop words, policies, contact details, market timings, delivery areas and charges. | Shop | Placeholders "[From Bhini: …]" and a demo rule "Free delivery in Pune" (pincodes starting 411 or 412) in `apps/shop/content/shop.config.ts`. | Amrita |
| D70 | Product photos. | Shop | Illustrations by product type, or the product's initial. A photo can replace them in one component (`components/art.tsx`). | Amrita |
| D71 | Sizes on the shop. | Shop | OPS products with the same name and shop category are one shop product with a size selector; the card shows the first size in stock. A price of 0 means "not set", so it is not sold. | Amrita |
| D72 | When can the stall sell? The TASK-17 brief says "OPEN sells, Locked cannot"; OPS says the opposite. | Shop billing | **OPS rule kept:** a day sells only while it is LOCKED (stock locked in). Not-locked and closed days cannot sell. The "Locked" pill shows while selling, as in the approved design. | Amrita |
| D73 | Matching website customers, and where the delivery address is kept. | Shop | Matched by mobile number (same name first, else the oldest active one), otherwise created. An existing customer is never changed. The delivery name and address go into the order's notes, because OPS orders have no address field. | Amrita + Parth |
| D74 | Delivery charges. | Shop | ₹0. OPS orders have no delivery line and refuse a payment above the items total, so a charge could only be collected on delivery. | Amrita + Parth |
| D75 | Products that don't expire (bamboo). | Shop | OPS needs an expiry on every batch; a year of 2090 or later shows as "No expiry". | Amrita |
| D76 | Orders placed but never paid keep their units reserved. | Shop / orders | Stay until someone cancels them in OPS. D62's 30-minute auto-cancel is not built. | Amrita |
| D77 | OPS request limits with website traffic. | Shop / API | Short caching (20–45 s), so browsing costs OPS a few calls a minute. With `TRUST_PROXY=loopback` on the API and `SHOP_FORWARD_CLIENT_IP=1`, login, order and billing limits count each real person. No OPS limit changed. | Parth |

### TASK-19 (UI/UX: official logo, Amrita's landing-page sketch, market screens)

All rows: **Built default (TASK-19), awaiting confirmation**, unless marked otherwise.

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D78 | Chat on the website. The BRD excludes WhatsApp automation. | Shop | A plain `https://wa.me/<number>` link (no API, no integration, no messages sent by the system). Number in `shop.config.ts`; empty hides the button. | Parth (against the BRD exclusion) |
| D79 | Reviews. The BRD excludes ratings, reviews and review widgets. | Shop | A Testimonials page with static quotes from config (placeholders until Amrita sends real ones) and an external "Review us" link to Google; empty hides it. No ratings, no review data stored. | Amrita + Parth |
| D80 | Content the website still needs. | Shop | Placeholders `[From Bhini: …]` and `example` links: Instagram and Facebook links, WhatsApp number, Google review link, About text, phone, email, address, map link, FAQs, testimonials, Terms & Conditions, Refund Policy (and the texts already listed in D69). | Amrita |
| D81 | Logo artwork (supersedes D58). | Brand | Traced from the official PNG (187 × 77 px): 16× smooth upscale, traced, the "NATURALS" band given more contrast so its thin letters survive; overlap with the original 0.81 at 4×. Edges are slightly irregular at very large sizes. Replace with the original vector (AI/EPS/SVG/PDF) when available: drop it in `docs/design/brand/` and regenerate. | Amrita |
| D82 | Contact form. | Shop | Not built (it needs a backend and somewhere to send messages). Contact page shows phone, email, address, WhatsApp, social and a map link. A later option. | Amrita + Parth |
| D83 | Customer on a market gift. | Farmers market | **Needs an API change, not built:** `POST /farmer-market/market-movements` has no customer field. The gift form asks for the customer in the note. About ½ day (one optional field, one migration column, tests). | Parth |
| D84 | Editing or cancelling a pre-order. | Farmers market | **Needs an API change, not built:** there is no update or cancel endpoint for market orders. About 1 day. Until then the Owner fixes it in the database or adds a corrected pre-order. | Parth |
| D85 | K1: the 401 in the OPS console on a full reload. | OPS web | Left as it is: silencing it means refreshing the token before the first call, which changes how sign-in works. Harmless. | Parth |

### TASK-21 (website content, sale price on market lines, Excel)

All rows: **Built default (TASK-21), from meeting notes, awaiting confirmation**, unless marked otherwise.

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D86 | No market information or billing on the website (meeting notes). The website and the market have separate prices. | Shop | The website shows and fetches nothing about the farmers market: no market section, tile, nav item, Contact market days, FAQ, promo line or config key. Website billing is removed (staff login, `/staff`, the billing bridge, the role switch, "Staff sign in" and "Open staff system"). `/staff*` redirects to the OPS sign-in (`SHOP_OPS_WEB_URL`) or home. Staff sell only in OPS → Farmers Market (BillingPad). An e2e scan fails on "market", "stall", "venue" or "farmers" in any route's text or HTML (no allow-list needed). **Service account:** the shop no longer calls any `farmer-market` endpoint; the "Website" account stays role Staff (OPS has fixed roles, none narrower that can still create customers and WEBSITE orders). A narrower role would be an OPS RBAC change. Supersedes the market parts of D66. | Amrita + Parth |
| D87 | "Our Story" and the founder. | Shop | `/about` is one "Our Story" page: brand story blocks, then "Meet the founder" (`#founder`) with photo, name, role, an 80–120-word bio and a quote. All from `about.story` and `about.founder` in `shop.config.ts`; `[From Bhini: …]` placeholders and a logo illustration until Amrita sends the text and photo. Linked from the Home story tile (replaces the "Next market" tile) and the footer. | Amrita |
| D88 | Menu label. | Shop | "About Us" becomes **"Our Story"** in the header menu, the phone tab bar and the footer. The address stays `/about` (no `/about-us` existed, so no redirect). | Amrita |
| D89 | Contact us dialog. | Shop | A footer "Contact us" button on every page opens a native modal dialog (a bottom sheet on phones): email, phone, address, each with Copy, plus `mailto:`, `tel:` and a map link. A link appears only when the value is real (an email address, 8–15 digits, an `https://` map URL), so placeholders show no broken links. No subscription form (P3); the footer keeps room for it. | Amrita |
| D90 | Historical market lines backfilled with the price at migration time. | Farmers market, reports | Migration 25 stores `unitPrice` on every sale and market order line from now on (walk-in, pre-order, pre-order import, generic sale; packing sales copy their order item's price). Old market lines never kept a price, so they get the product's `sellingPrice` on the day the migration runs (order-linked sales get their exact order price). Reports value market sales with the stored price: Sales by Product and Customer History gain **Market Value**, the Daily Business Summary gains **Sold value** per market, the sales CSV/Excel gain **Unit Price** and **Line Value** (new columns at the end). A row with no price falls back to today's product price. Gifts and samples stay unvalued (stock movements, as today). Market dues still come from the stored pending amount. Supersedes the "no price" part of D24. | Amrita + Parth |
| D91 | Excel imports: limits, matching and who. | Imports | Upload limit 5 MB and 5,000 rows per file (`IMPORT_MAX_BYTES`, `IMPORT_MAX_ROWS`). Products match by SKU (update; empty cells keep the current value; no price beyond the single selling price); opening stock reuses the TASK-13 rules (a known batch is skipped); customers match by phone, or by exact name when there is no phone; pre-orders: one per customer (name + phone) per DRAFT market day, an existing one is skipped. Products and opening stock are Owner only; customers and pre-orders are Owner and Staff, as on their screens. The CSV opening-stock screen and route stay. | Amrita (which imports she uses), Parth (limits) |
| D92 | Excel exports. | Reports | Every CSV export also answers as .xlsx (same columns and rows) when asked for Excel; OPS shows **Download Excel (.xlsx)** first and **CSV** second. Numbers typed with Indian grouping, dates dd-mm-yyyy (times in IST), frozen header; codes, phones, SKUs and batch numbers stay text. Totals rows appear where the CSV already has them. The 7 older `/excel` endpoints are kept unchanged for anything that uses them. | Parth |

### TASK-22 (staging on Render free + Vercel Hobby, approved by Parth)

All rows: **Built default (TASK-22), awaiting confirmation**.

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D93 | Demo payments on staging. D68 allowed the demo provider only against an OPS API on the same machine. | Shop | The demo provider also runs when `STAGING=1` and `SHOP_DEMO=1` are both set (the staging site, synthetic data only); the pay page keeps its "Demo payment, no money moves" banner. Production sets neither, so it still refuses `demo`. | Parth |
| D94 | Staging hosting and limits. | All | Render free (Singapore): PostgreSQL `bhini_staging` + the API, from `render.yaml`; Vercel Hobby: OPS web (`apps/web`) and the shop (`apps/shop`), both from branch `in-progress`. Synthetic demo data only, own logins generated on the laptop (not the documented demo passwords). The free API sleeps after 15 minutes idle (wake script, longer shop timeout, "Connecting to server…" on the OPS login); Render's free database expires after 30 days (reseed or upgrade). Migrations run at API start because the free plan has no pre-deploy step. | Parth |

### TASK-26 (Amrita's messages of 25 Dec 2026)

D95–D104 belong to TASK-23 (branch `task/23-website-settings`, waiting for approval), so this list continues at D105. All rows: **Built default (TASK-26), awaiting confirmation**, unless the row says otherwise.

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D105 | "Not able to create invoice." How-to, bug or missing feature? | Invoices, Orders, Payments | **Usability bug plus a real bug; the rule is unchanged.** An invoice needs a CONFIRMED order and a recorded payment (D30, BRD 10.7 "agreed payment status rule"); packing is not needed. The screen offered every order and refused without a way forward. Now ready orders come first, the others say what is missing with a link, and the order screen links to its invoice. Real bug: a PENDING payment could not be saved (the screen refused 0, the API refused anything else); fixed. | — |
| D106 | **Invoice before payment for credit customers?** The user manual (workflow C) said "invoice, then record the payment when it comes", which the system refuses (D30). | Invoices | Unchanged: some payment first, even a part. If Amrita invoices credit customers before they pay, the rule can be relaxed for DIRECT orders. | Amrita |
| D107 | "Not able to convert bulk batch into packets." | Batches | **Bug (no explanation), missing step, and demo data.** A bulk batch packs only into products with exactly the same name and unit, and a pack weight. The name was free text and a mismatch gave an empty list with no reason. The rule stays. The form now suggests product names and warns while typing; the batch page says why the list is empty; the Owner can add a size there (**Add packet size** creates the size product, PROVISIONAL and off the website) or point an unpacked batch at the right product. Staff are told to ask the Owner, because products are Owner only. The demo bulk batch was named "Hair oil base (demo)", which no product has; the seed now uses "Hair Oil". | — |
| D108 | Where to record raw materials that arrive? | Raw materials | **Built (instruction of 25 Dec 2026: Amrita needs it now, Parth asked to close the pending tasks).** For the record, BRD v1.2 does not include it: 10.17 (p. 45–46) is "for reference and accountability only" and excludes "raw-material stock calculation"; 8.2 (p. 27) excludes "full raw-material inventory automation"; 1.1 treats anything not listed as outside the phase. The first proposal is kept in `verification/TASK-26/RAW_MATERIALS_PROPOSAL.md`. **Built:** Make → Raw Materials: list with on hand, Add material, Receive, Receipts with filter and Excel, Excel import. Owner and Staff. On hand = received − used on batches, matched by material name, kg/g and L/ml converted. Using more than is there warns and never blocks. Entries in a unit that cannot be converted are counted separately and shown. Uses recorded before the first arrival count too. Entries are never edited: a mistake is corrected by a minus quantity with a note, on arrivals and now also on batch entries (extends D32). **Not built:** costs, purchase orders, recipes, low-stock alerts, renaming a material. | Parth (to know it is outside the BRD) |
| D109 | Website font. | Shop | **Merriweather Sans for titles and text (Amrita, 25 Dec 2026: Option 1).** Self-hosted through `next/font`, `display: swap`, size-adjusted fallback; replaces Bricolage Grotesque and Geist in the shop. OPS and `@bhini/ui` keep their fonts (the shop overrides the two font variables). The hero title scales 44–56 px on desktop so its buttons stay inside the card. The preview picture she was sent was drawn in a similar fallback font, so she should confirm on the new previews. | Amrita |
