# Decisions (TASK-01 to TASK-29)

Every open business (Amrita) or technical (Parth) question raised in the task reports, with what the code does today.
Nothing here blocks the code from running; each row changes behaviour only once decided.

## Open decisions

Only what still needs an answer. Everything else below is built, replaced or answered.

**Parth**
- Hosting, domain and HTTPS; with it `TRUST_PROXY` and where the backups go (D41, D42, D43). The kit is ready: `docs/GO_LIVE.md`
- Review and merge of `task/27-client-review`
- Product code and batch structure (D125, with Amrita)
- Website settings in the staff system (D95–D104): on staging since 27 Dec with Guru's yes
- Payment gateway for the website (D59, D60, D68)
- Customer on a market gift, about half a day (D83)
- Email sign-up on the website; the console line after a reload (D85)
- Sign-in refreshes per shop address (D51)

**Amrita**
- The product list with prices (D01), then: a price per market? (D124, with Parth)
- The stock count (D50) and the go-ahead to load real data (D44)
- Business details for the invoice (D28); GST registered or not, and the rates (D129)
- Website: words, links, photos, story, reviews (D69, D80, D131); delivery areas and charges (D63)
- What was "I don't want this" on the landing page: the farmers market part? (D128)
- What Staff may do (D02); incentive formula (D33)
- Market: orders after the start (D114), "running low" at 5 (D117), a hand-over by mistake (D119)
- Unpaid website orders keep their stock until cancelled (D76)
- Hindi or Marathi words for Staff (D122)
- Old sheets: what counts, what is still owed (D04 to D13)

**Built, waiting for a short "yes" from Amrita:** the other rows marked "awaiting confirmation".

## All decisions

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
| D14 | Market venues: fixed list or free text? Old market days show "Unspecified". | Farmers market | **Superseded by TASK-27: pickup points with a remembered list replace the venue.** Before: Free text; Owner can edit the venue. | — |
| D15 | Closing a market day with unaccounted stock: Owner note enough, or automatic return? | Farmers market | **Superseded by D116 (TASK-27): a car closes with a difference when somebody writes what happened.** Before: Owner closes with a note; flagged on the dashboard. | — |
| D16 | Pre-order form products that match no product: add a mapping? | Farmers market | **Superseded by TASK-27: the Google Form import lets the Owner match every column to a product, and remembers it.** Before: Reported and skipped. | — |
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
| D30 | Invoices for unpaid orders (credit customers)? | Invoices | **Superseded by D110 (TASK-27): any confirmed order can be invoiced, paid or not.** Before: A payment must be recorded first. | — |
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
| D47 | Extra stock definition | Farmers market | **Superseded by D112 and D115 (TASK-27): per car there is an order crate and an extra crate; only the extra crate is for walk-ins.** Before: **Built default — awaiting confirmation (TASK-13 WP-B):** computed per product of a market day: extra = sent − pre-ordered (cancelled pre-orders left out), short = pre-ordered − sent; no unit-level attribution of which sold units were extra. | — |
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
| D62 (TASK-14 D54) | Unpaid website order auto-cancel window. | Shop | **Superseded by D76: an unpaid website order stays until somebody cancels it; the 30-minute rule is not built.** Before: 30 minutes. | — |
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
| D70 | Product photos. | Shop | **Superseded by D130 (TASK-28): photos are files in one folder, used after the next build.** Before: Illustrations by product type, or the product's initial. A photo can replace them in one component (`components/art.tsx`). | — |
| D71 | Sizes on the shop. | Shop | OPS products with the same name and shop category are one shop product with a size selector; the card shows the first size in stock. A price of 0 means "not set", so it is not sold. | Amrita |
| D72 | When can the stall sell? The TASK-17 brief says "OPEN sells, Locked cannot"; OPS says the opposite. | Shop billing | **OPS rule kept:** a day sells only while it is LOCKED (stock locked in). Not-locked and closed days cannot sell. The "Locked" pill shows while selling, as in the approved design. | Amrita |
| D73 | Matching website customers, and where the delivery address is kept. | Shop | Matched by mobile number (same name first, else the oldest active one), otherwise created. An existing customer is never changed. The delivery name and address go into the order's notes, because OPS orders have no address field. | Amrita + Parth |
| D74 | Delivery charges. | Shop | **Superseded by TASK-27: every order can have a shipping charge; it is in the total and on the invoice.** Before: ₹0. OPS orders have no delivery line and refuse a payment above the items total, so a charge could only be collected on delivery. | — |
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
| D84 | Editing or cancelling a pre-order. | Farmers market | **Superseded by TASK-27: every pre-order has Change and Cancel order.** Before: **Needs an API change, not built:** there is no update or cancel endpoint for market orders. About 1 day. Until then the Owner fixes it in the database or adds a corrected pre-order. | — |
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

### TASK-23 (Settings → Website: the Owner manages the website content)

All rows: **Built default (TASK-23), from client request, awaiting confirmation**.

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D95 | Where website pictures live. | API, shop | Founder photos and gallery pictures are stored **in PostgreSQL** (`media_assets`: bytes, type, size, width/height, SHA-256, alt, caption) and served by `GET /public/media/:id` (a year of cache, `immutable`, ETag, 304 on revalidation); the shop serves them from its own origin at `/media/:id`. Reason: Render's free disk is wiped on every restart and no object storage is chosen. **Move to object storage (S3/Cloudinary) at go-live if the volume grows** (30 gallery pictures × 5 MB is the ceiling today). The same file uploaded twice is stored once. | Parth |
| D96 | **Approved by Guru for staging, 27 Dec.** **Reviews entered by the Owner: a BRD scope change.** The BRD excludes ratings, reviews and review widgets, and D79 kept only static testimonials and a Google link. | OPS, shop | Built because Amrita asked for it: the Owner types reviews (or imports them from Excel) in Settings → Website → Reviews: name as shown, optional product, 1–5 stars, text (600 characters), date, source (for her records only, never shown) and visible / featured. The website shows the average and count of **visible** reviews only, a "What customers say" strip on Home (up to 6 featured), a Reviews panel from the Reviews tab, the product's own reviews on its page, and the list on the Testimonials page. No customer can post a review on the website. Before any real review goes live, the customer's OK to quote them is needed. Supersedes D79. **Needs Amrita's and Parth's OK.** | Amrita + Parth |
| D97 | The top band when the visitor asks for less motion. | Shop | **The look and movement are now those of D127; text and speed come from here.** The band scrolls at the Owner's speed (one loop of three messages: slow 45 s, normal 30 s, fast 18 s), stops while the pointer is on it or a control in it has focus, and has a pause/play button. When the device asks for reduced motion (Windows "Animation effects" off, iOS "Reduce Motion"), it does **not** freeze and does not scroll: one message at a time, changing every **4 seconds** with a short fade; hover, focus and the button stop that too. | Amrita |
| D98 | Founders and team. | OPS, shop | 0 to **6** people (name, role as free text, optional photo, bio, optional quote, show/hide), shown on Our Story after the story: one person alone and large, two or more side by side (stacked on phones). Heading: the Owner's own text, or "Meet the founder" (one visible) / "Meet the founders" (more). `/about#founder` and `/about#founders` both work; Home and the footer link to whichever fits. The bio has an **80–150 word** guide (OPS shows the count in sand when outside it) but saves anyway; the hard limit is 1,500 characters. No photo shows the logo illustration. With nobody visible the section is hidden. | Amrita |
| D99 | Picture limits. | OPS, API | JPG, PNG or WebP only, recognised by the file's bytes (not its name); SVG, GIF and anything else are refused. 5 MB a picture, 30 in the gallery, alt text required (caption optional). **No resizing**: the API has no image library and none is added (`sharp` only comes with Next for the shop's own images), so the 5 MB limit stays; width and height are read from the file header. | Parth |
| D100 | Reviews: details. | OPS, API, shop | Up to **6 featured** on Home (the API refuses a seventh). Seeding adds **no** placeholder reviews (a made-up rating would mislead), so until the first visible review the website hides the rating and shows "No reviews yet"; the demo and staging have synthetic reviews from "Synthetic …" people. The Excel import (template, check, then import; `.xlsx` export) skips a row whose name, date and text already exist. | Amrita |
| D101 | Market words in website content. | OPS | The TASK-21 rule (D86) stays: nothing about the farmers market on the website. OPS does **not block** a save that mentions it; the card shows "Check the wording" naming the field (for example "Top band → messages 2 → text"), and the editors warn while typing. The shop e2e scan (E34) still fails on any such word, so the demo content stays clean. | Amrita |
| D102 | Formatting in story, bios, FAQs and policies. | OPS, shop | Simple marks only: an empty line starts a paragraph, `**bold**`, `*italic*`, `[link text](https://…)` (and `mailto:`). No HTML is ever rendered, so typed text cannot inject anything. OPS shows a live preview next to the text box. | Amrita |
| D103 | How fast an OPS change reaches the website. | API, shop | Within about a minute: the API caches the public content 60 s (cleared on every save) and the shop keeps it 60 s. If OPS does not answer (5 s), the shop shows the last good copy, or the `shop.config.ts` defaults if it never had one, so the website never breaks; every page is now rendered per request (it was partly static). | Parth |
| D104 | The fixed Reviews tab and the Testimonials page. | Shop | The tab now opens the Reviews panel (a side panel on the left, a bottom sheet on phones; Esc closes, focus stays inside) instead of going to `/policies/testimonials`. The footer's **Testimonials** link stays and lists the visible reviews; "Write a review on Google ↗" appears in both when the Google link is set. | Amrita |

### TASK-26 (Amrita's messages of 25 Dec 2026)

D95–D104 belong to TASK-23 (above), so this list continues at D105. All rows: **Built default (TASK-26), awaiting confirmation**, unless the row says otherwise.

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D105 | "Not able to create invoice." How-to, bug or missing feature? | Invoices, Orders, Payments | **Superseded by D110 (TASK-27): an invoice needs a confirmed order, not a payment.** Before: **Usability bug plus a real bug; the rule is unchanged.** An invoice needs a CONFIRMED order and a recorded payment (D30, BRD 10.7 "agreed payment status rule"); packing is not needed. The screen offered every order and refused without a way forward. Now ready orders come first, the others say what is missing with a link, and the order screen links to its invoice. Real bug: a PENDING payment could not be saved (the screen refused 0, the API refused anything else); fixed. | — |
| D106 | **Invoice before payment for credit customers?** The user manual (workflow C) said "invoice, then record the payment when it comes", which the system refuses (D30). | Invoices | **Superseded by D110 (TASK-27).** Before: Unchanged: some payment first, even a part. If Amrita invoices credit customers before they pay, the rule can be relaxed for DIRECT orders. | — |
| D107 | "Not able to convert bulk batch into packets." | Batches | **Bug (no explanation), missing step, and demo data.** A bulk batch packs only into products with exactly the same name and unit, and a pack weight. The name was free text and a mismatch gave an empty list with no reason. The rule stays. The form now suggests product names and warns while typing; the batch page says why the list is empty; the Owner can add a size there (**Add packet size** creates the size product, PROVISIONAL and off the website) or point an unpacked batch at the right product. Staff are told to ask the Owner, because products are Owner only. The demo bulk batch was named "Hair oil base (demo)", which no product has; the seed now uses "Hair Oil". | — |
| D108 | Where to record raw materials that arrive? | Raw materials | **Built (instruction of 25 Dec 2026: Amrita needs it now, Parth asked to close the pending tasks).** For the record, BRD v1.2 does not include it: 10.17 (p. 45–46) is "for reference and accountability only" and excludes "raw-material stock calculation"; 8.2 (p. 27) excludes "full raw-material inventory automation"; 1.1 treats anything not listed as outside the phase. The first proposal is kept in `verification/TASK-26/RAW_MATERIALS_PROPOSAL.md`. **Built:** Make → Raw Materials: list with on hand, Add material, Receive, Receipts with filter and Excel, Excel import. Owner and Staff. On hand = received − used on batches, matched by material name, kg/g and L/ml converted. Using more than is there warns and never blocks. Entries in a unit that cannot be converted are counted separately and shown. Uses recorded before the first arrival count too. Entries are never edited: a mistake is corrected by a minus quantity with a note, on arrivals and now also on batch entries (extends D32). **Not built:** costs, purchase orders, recipes, low-stock alerts, renaming a material. | Parth (to know it is outside the BRD) |
| D109 | Website font. | Shop | **Merriweather Sans for titles and text (Amrita, 25 Dec 2026: Option 1).** Self-hosted through `next/font`, `display: swap`, size-adjusted fallback; replaces Bricolage Grotesque and Geist in the shop. OPS and `@bhini/ui` keep their fonts (the shop overrides the two font variables). The hero title scales 44–56 px on desktop so its buttons stay inside the card. The preview picture she was sent was drawn in a similar fallback font, so she should confirm on the new previews. | Amrita |

### TASK-27 (client review of 25 Dec 2026: market workflow, invoices, shipping)

All rows: **Built default (TASK-27), awaiting confirmation**, unless the row says otherwise. On branch `task/27-client-review`.

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D110 | Invoice before payment. | Invoices | Any confirmed order can be invoiced, paid or not (Amrita, 25 Dec: she sends the bill first). Supersedes D30 and D106. The invoice shows total, shipping, paid and balance due. | — |
| D111 | Shipping on an order that already has an invoice. | Orders, Invoices | The screen asks, then the same invoice number shows the new shipping and total; the change is in Activity. If invoices must never change once sent (GST), a credit note or a second invoice is needed instead. | Parth |
| D112 | One stock for everything. | Stock | Pre-orders of all market days, open orders and the website draw on one number: in stock, minus open orders, minus open pre-orders. A pre-order over it is refused with the number left. | — |
| D113 | Who picks the batch when a car is loaded or a pre-order handed over? | Farmers market | The system, soonest expiry first. Staff choose nothing. Different from packing an order, where Staff choose (D46, D57). | Amrita |
| D114 | New pre-orders after **Start market**. | Farmers market | Not taken: sell as a walk-in, or the Owner taps **Back to planning**. | Amrita |
| D115 | Can a walk-in buy something kept for a pre-order? | Farmers market | No. Only the extra stock of that car is for sale. At closing, uncollected pre-orders go back in stock or move to the next market. | Amrita |
| D116 | Who closes a car? | Farmers market | Staff close their own car, also with a difference if they write what happened. The Owner closes the whole day. With one car, closing it closes the day. | Amrita |
| D117 | "Running low" level. | Farmers market | 5 or fewer left after pre-orders. | Amrita |
| D118 | The same person answers the form twice. | Google Form import | Both answers are shown and the second is marked for a look; nothing is merged by itself. | Amrita |
| D119 | A handover made by mistake. | Farmers market | No undo. The Owner corrects it with a stock movement and in Dues. An undo is about 1 day. | Amrita |
| D120 | UPI at the stall. | Payments | Pre-orders: UPI stays pending until **Payment received** is tapped. Walk-in: **Payment received** is part of the sale; otherwise use Pay later. | Amrita |
| D121 | Product code length. | Products | 2 to 40 characters (was 3), so AN works. | — |
| D122 | Hindi or Marathi labels for Staff? | Staff screens | **Not built.** English in short words (`docs/GLOSSARY.md`). One language is about 2 days plus her check of the words. | Amrita |
| D123 | Text size rule for Staff. | Staff screens | Nothing under 16 px, except the menu at the bottom of the phone. | — |
| D124 | Price per farmers market. | Products | **Not built.** She named three prices once and later two (market and courier). The product list template has a column per market, which the import names as "not imported". | Amrita, then Parth |
| D125 | Product code and batch structure. | Products | **Not built.** Options in `verification/TASK-27/SKU_BATCH_OPTIONS.md`. | Parth + Amrita |
| D126 | The old command-line pre-order import (`preorder-import`). | Farmers market | Kept for the go-live data load; it does not check the shared stock. Use the screens for a live market. | Parth |

### TASK-28 (audit of the client review, home page)

All rows: **Built default (TASK-28), awaiting confirmation**. On branch `task/27-client-review`.

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D127 | Where does the green band go, and how does it move? | Website | Amrita's sketch has no band, only the line between the menu and the main part. It sits on that line: below the menu, directly above the hero (it was above the menu). 48 px, one round in 30 s. With reduced motion one message every 4 s. Hidden in the installed app, as before. | Amrita |
| D128 | What was "I don't want this" on the landing page (F 55:44)? | Website | Read as the farmers market section: same words as F 21:32, and it is gone (D86). Parth's email lists "market information" for the landing page; Amrita's word was followed. | Amrita, Parth |
| D129 | Tax on the invoice ("extra taxes … will also be", F 07:32)? | Invoices | **Not built.** The invoice has items, shipping, paid and balance. Tax lines need her GST status and the rate per product, and are accounting (out of scope). | Amrita, then Parth |
| D130 | Product photos. | Website | Files in `apps/shop/public/products/`, named after the product, used after the next build. Uploading them in the staff system is part of TASK-23 or later. | Parth |
| D131 | Customer words on Home while the BRD excludes reviews (D79). | Website | The same static placeholders as the Testimonials page. No ratings, nothing collected. Taking the section out is one block. | Amrita, Parth |

### TASK-29 (leftovers and the go-live kit)

All rows: **Built default (TASK-29), awaiting confirmation**. On branch `task/27-client-review`.

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D132 | Is a payment method chosen beforehand anywhere? | Payments, Website | No. Record payment, Dues and the website checkout start empty; UPI is only the first button. One exception: **Mark received** shows the method the person said they expected. Replaces "UPI first" as a preset (TASK-27). | Amrita |
| D133 | A market that ran on paper: which date do its sales get? | Farmers market | The market day, 6:00 pm, so the day's report is right. Who typed it in, and when, is in Activity. Owner only. | Amrita |
| D134 | Walk-in money on paper that is less than what was sold. | Farmers market | The rest is saved as Pay later and shows in Dues. More money than sold is refused. | Amrita |
| D135 | How are staff users added at go-live? | Users | By hand, about a minute each; no Excel import. | Parth |
| D136 | Dates. | All | dd-mm-yyyy in India's time on every screen, sheet and file. Two exceptions: the date box in a form looks the way the browser is set, and CSV files keep yyyy-mm-dd for other programs. | — |

### TASK-30 (merge to staging, 27 Dec 2026)

| ID | Question | Module | Built default | Who |
| --- | --- | --- | --- | --- |
| D137 | Do the moving products on Home use product photos or the pictures of Settings → Website? | Website | **Product photos** (the files of D130). Founder and gallery pictures appear only on Our Story and in "From our workshop"; they never replace a product photo. | Parth |
| D138 | Reviews on Home when nothing is featured. | Website | The three placeholders of D131 stay until the Owner features a first review; then only real entries show. | Amrita |
| D139 | Who changes the photos of a product, and which win? | Website | The Owner, in Settings → Website or on the product. Uploaded photos replace the files of D130; without either the drawing stays. All sizes of a product show their photos together, the main photo first. | Amrita |
| D140 | Ingredients and How to use. | Products, Website | Two optional fields on each product (new columns). Empty: the website hides that part. | Amrita |
| D141 | What stays outside Settings → Website? | Website | Category names (Products), the delivery rule and its line (D69), button words, the notice on the test website. | Parth |
| D142 | Several hero pictures. | Website | They fade every 6 s, stop on pause, and stay still when the visitor's device asks for less motion. | Amrita |
