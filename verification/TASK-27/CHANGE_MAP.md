# TASK-27 change map: the 25 Dec client review

F = full transcript, S = supplementary. "Today" was checked in the code of `1022ed5` and, for R4, R18, R21 and R25, by running it on a local copy with made-up data.
Test names: `A-…` API (`apps/api/src/farmer-market/task27.e2e.spec.ts`, `apps/api/src/orders/task27-orders.e2e.spec.ts`; A-TPL in `apps/api/src/excel/task21d.e2e.spec.ts`), `O/P/K` staff-system screens (`apps/shop/e2e/task27.e2e.mjs`), `M` the market day (`market.e2e.mjs`), `UX/NDE` tap budgets and dead ends (`ux.e2e.mjs`), `W` the client walkthrough (`rehearsal27.mjs`), `E51` website (`shop.e2e.mjs`). Decisions: D110–D126 in `docs/DECISIONS_PENDING.md`.

| ID | Time | She said / needs | App | Screen | Today | Change | Type | Test | Status |
|---|---|---|---|---|---|---|---|---|---|
| R1 | F 00:43 | Didn't understand the difference between an order and an invoice | Staff system | `/orders`, `/invoices` | No explanation on either page | One-line help on both pages and in the guide | UX | O1 | done |
| R2 | F 01:29, 02:14, 02:45, 11:21 | Where do shipping charges go? Must show on the invoice | Staff system, API | `/orders` form, `/orders/[id]`, invoice PDF | No shipping anywhere; total = items only | Shipping stored once on the order; own invoice line; in total, dues, reports, exports | feature | A-SHIP, O3, O4 | done |
| R3 | F 03:00–04:36 | "Confirm this order" meant nothing; the control was at the bottom | Staff system | `/orders` | Status is a drop-down in a details block below the whole order list | Order page `/orders/[id]`: status and ONE next-step button at the top, 4-step progress line | UX | O1, UX1 | done |
| R4 | F 05:49–09:28 | She sends the bill before payment; 5–10 % pay after receiving the goods | API, staff system | `/invoices`, invoice PDF | API refuses: "Payment is required before creating an invoice" | Any confirmed order can be invoiced; PDF shows Total, Shipping, Paid, Balance due | bug | A-INV, UX1 | done |
| R5 | F 07:41, 10:45 | Pending must hold the amount and UPI, without counting as paid | API, staff system | `/orders/[id]`, `/payments` | PENDING forces the amount to 0 | Received / Not received yet; expected amount and mode; Mark received | bug | A-PEND, UX2, UX3 | done |
| R6 | F 10:56 | Nobody pays orders by cash | Staff system | `/payments`, Dues | Order form defaults to UPI, but Dues → Collect defaults to CASH | UPI first, then Bank transfer (new); cash last | UX | A-PEND, UX2, O5 | done |
| R7 | F 11:21 | Pending + amount + shipping, and still an invoice | API, staff system | Record payment | Not possible | "Add shipping charge" inside Record payment | feature | A-SHIP, O4, UX4 | done |
| R8 | F 11:47–16:03 | How do I pack 3 kg into 50 g and 25 g packets? | Staff system | `/batches/bulk/[id]` | Works, but the form is far down the page under other tables | **Pack into packets** screen: several sizes, add a size inline, live preview | UX | P1, UX5 | done |
| R9 | F 14:31; S 08:09 | Variant size vs pack weight | Staff system | `/products`, `/batches` | Labels are "Variant / size", "Pack weight" with no help | Exact labels and help text | UX | P3 | done |
| R10 | F 16:26–18:54 | Couldn't find the packed goods in Stock; 25 g or 250 g? | Staff system | `/stock`, pack screen | Stock hides the size, shows the product's internal id, and sorts by expiry, so new packs are far down | Size and pack weight in Stock; result "Added to stock: …" with **View in Stock**; unit next to the number | bug | P1, P2, NDE4 | done |
| R11 | F 19:16 | Check batch number and expiry after packing | Staff system | Pack result, `/stock` | Result only says "Packed N g into stock" | Result names batch and expiry | UX | P1, P2 | done |
| R12 | F 19:31–20:56 | Latest first | Staff system, API | Stock movements, Batches, Stock, Orders, Invoices, Payments, Dues, Market days | Stock sorts by expiry; batches by code; the rest newest first | Newest first by default; other order still selectable | UX | P5 | done |
| R13 | S 08:37–12:06; F 51:48 | SKU stays, batch number changes: AN, AN2-26 | Staff system (labels), decision | `/products`, `/batches` | SKU and batch are separate in the database already; she can type a batch code; no suggestion | Labels, suggested editable batch code, SKU_BATCH_OPTIONS.md. No storage change | decision | P3 | labels done; structure is for Parth (D125) |
| R14 | F 21:29–23:52 | No farmers market on the website; internally in sync with stock and money | Website (check), API | Shop pages and API | Removed in TASK-21; only checked by hand | Automatic test that fails if market data appears in the shop | bug guard | E51 | done |
| R15 | F 24:02–25:24 | One route, several pickup points on one day (Montvert, Rohi) | API, staff system | `/market-events/[id]` | One free-text venue per day | Pickup points with optional time, each on a car; saved list | feature | A-PLAN, M1, UX6 | done |
| R16 | F 26:02–27:20 | Google Form: name, mobile, pickup point, items | API, staff system | Pre-orders step | Import exists but only in our own template | Import the Google Form file itself, with remembered column matching | feature | A-FORM, UX7, W2 | done; to try with her real file |
| R17 | F 28:12 | Each market allows different products | API, staff system | Plan step | No list; any product | Product list per day with optional limit; copy from last; download for the form | feature | A-LIST, K2 | done |
| R18 | F 29:28–31:36, 34:29 | 10 in stock is 10 for all forms and the stall together | API | Pre-orders | Pre-orders don't reserve anything: 10 + 10 can be taken from 10 | Reservations across all market days; refuse with the number left; Sold out | bug | A-RES, M2, K3 | done |
| R19 | F 33:59, 43:01; S 01:28 | Two routes at the same time; each car has an order crate and an extra crate | API, staff system | Load cars step | One stock pool per day | Stock, sales and closing per car; order and extra crates | feature | A-CAR, M4, W4 | done |
| R20 | F 35:48–38:21 | Demo flow: send, pre-order, lock, sell | Staff system | `/market-events/[id]` | Works, but she could not follow it | 6-step guided page | UX | M1–M8, W1–W6 | done |
| R21 | F 38:28–39:22 | Close day did not work | Staff system, API | Close day | **Reproduced**: see the B1 note below | Count what came back; difference needs a note; button always leads somewhere | bug | A-CLOSE, M7, W6 | done |
| R22 | F 39:33–40:22 | Running low during the week: she removes items from the form by hand | Staff system | Pre-orders step | Nothing | Running low list; "Remove from your Google Form" | feature | K3, W2 | done |
| R23 | F 40:25–41:09 | Friday: totals, share, corrections, late orders | API, staff system | Pre-orders, Check & share | No edit or cancel of a pre-order | Edit, cancel, add by hand; verification Excel | feature | A-EDIT, UX8, K3, K4 | done |
| R24 | F 41:09–42:54; S 00:00 | Two crates; counts what comes back; tallies by hand | API, staff system | Load cars, Close day | Returns typed line by line; pre-orders never become sales, so they stay unaccounted | Handover makes the sale; count with expected numbers filled in; tally done by the system | feature | A-CAR, A-CLOSE, M5, M7 | done |
| R25 | F 44:58; S 03:26 | "Walk-in sales are entered while the market day is locked…" | API, staff system | Walk-in | Reproduced word for word | Plain words + **Start market** button | bug | A-WALK, M3, M5 | done |
| R26 | F 46:07–46:53; S 04:37 | Day report: opening, sent, sold, left, pre-orders, which route and point | API, staff system | Close day | CSV per batch, no route, no opening stock, no pre-orders | Day report per car, per pickup point and combined, on screen and in Excel | feature | A-REPORT, M8, W6 | done |
| R27 | F 47:24–48:21; S 05:57 | Mindless, effortless; staff get no training | Staff system | All, first the market | One long page for everyone | Stepper; Staff see only steps 4–6 and their car; tap budgets | UX | UX1–UX11, NDE1–NDE5, M3, M9 | done |
| R28 | S 07:42; F 49:20 | Amrita isn't clear on the market flow yet | Docs | — | — | WALKTHROUGH.md, 15 minutes, rehearsed | content | W1–W7 | done |
| R29 | S 13:06–15:54 | Landing: reviews, social links, contact, story, product carousel | Content only | Website home | Built where content exists; the carousel is not built | LANDING_PENDING.md; build nothing | content | — | list written; content from Amrita |
| R30 | S 16:08–20:31 | Product master: one row per product, single source of truth | API (note only), docs | Products import | Import has 11 columns; extra columns are silently ignored | Template that imports as it is; ignored columns are named in a note | content | A-TPL | template done; her list still to come |
| R31 | S 16:38 | Resellers, own rates | Later | — | — | Not in this task | decision | — | later |
| R32 | F 01:56, 57:59; S 17:18, 20:31 | Prices per market. She also says **two** sets are fixed: farmers market and courier | Later | — | One price per product | Dependency on her list; see Decisions Parth owes | decision | — | blocked (Amrita, then Parth) |
| X1 | F 37:07–37:20 | Phone refused: "must be 10 digits" while saving a pre-order | API, staff system | Pre-order form | A number with +91 or spaces is refused | Accept +91, 0 and spaces; keep the 10 digits | bug | A-EDIT, K3 | done |
| X2 | F 41:09 | Her sheet has a total per customer next to the pickup point | Staff system | Check & share | No amounts per pre-order | Amount per customer in the list and the Excel | feature | K4 | done |
| X3 | F 22:07–23:14 | Parth first said "on the website", then "hidden from the website" | — | — | OPS only | Kept OPS only (R14) | decision | E51 | done |
| X4 | F 35:17 | Few Sundays, many markets, so days are split between people | Staff system | Market days | Two days on one date are allowed | Kept, with shared stock | feature | A-RES | done |
| X5 | S 21:00–22:00 | Wants the landing page screenshot by mail | Content only | — | — | Files exist in `verification/TASK-26/landing`; Guru sends | content | — | Guru to send |
| X6 | S 22:45–23:03 | Go live as soon as possible; employees will test | — | — | Staging only | BLOCKERS.md | decision | — | blocked (Parth) |

## B1: why Close day failed (R21), reproduced 26 Dec

Same steps as in the meeting, on made-up data: send 10 × BT-2601, pre-order of 10, lock, sell 1, **Close day**.

1. The day has 9 toothbrushes "unaccounted", because a pre-order can never be handed over: it doesn't become a sale, so its stock stays open for ever.
2. Close day then opens a box *under* the wide stock table. For the Owner on a laptop it starts at 842 px of a 900 px screen; for Staff on a phone at 958 px of 844 px. Nothing seems to happen.
3. Staff are told to ask the Owner, with no button. The API answers 409 for Staff and 400 for the Owner without a note.

With the pre-order handed over or not, the result was the same, because there was no way to hand it over. Screens: `before/close-day-owner-1440.png`, `before/close-day-staff-390.png`.

**Fixed:** Hand over turns a pre-order into a sale; Close day is a step of its own with the expected count filled in; a difference needs only a note, also for Staff; the button says what is left to do. Tests A-CLOSE and M7. Screens: `walkthrough/14-phone-count.png` to `16-day-report.png`.
