# TASK-28 audit: every request, checked on the running build

Build: `05db4f2` on localhost, 27 Dec 2026, made-up data. Everything below was run again for this audit, not copied from a report:
rehearsal W 7/7, client issues C 18/18, market M 9/9, orders and packing O/P/K 11/11, tap budgets UX/NDE 18/18, a probe of Home at 390, 834 and 1440 (`before/`), and the font check. Website tests E and API tests A run again in the full regression at the end; `REPORT.md` has the numbers.
F = full transcript, S = supplementary, Email = Parth, 26 Dec. "Status" is **now**, after this task's fixes; what it was before stands behind it. G numbers are in `FIX_PLAN.md`.

| ID | Source | What was asked | App | Screen | Verified status | Gap |
|---|---|---|---|---|---|---|
| R1 | F 00:43 | Difference between order and invoice | Staff system | Orders, Invoices | Done ✓ O1 |  |
| R2 | F 01:29, 02:14, 02:45 | Shipping on the order and on the invoice | Staff system, API | New order, order page, invoice | Done ✓ O3, O4, UX4 |  |
| R3 | F 03:00–04:36 | "Confirm this order" was not understood | Staff system | Order page | Done ✓ C1, C2, UX1 |  |
| R4 | F 05:49–09:28 | Send the bill before payment | Staff system, API | Order page, Invoices | Done ✓ UX1, C2, W7 |  |
| R5 | F 07:41, 10:45 | Pending keeps its amount and UPI, does not count as paid | Staff system, API | Record payment, Dues | Done ✓ C3, UX2, UX3 |  |
| R6 | F 10:56 | Nobody pays orders by cash: UPI first | Staff system | Payments | Done ✓ UX2, C3 |  |
| R7 | F 11:21 | Pending + amount + shipping, still an invoice | Staff system | Record payment | Done ✓ O4, W7 |  |
| R8 | F 11:47–16:03 | Pack 3 kg into small packets | Staff system | Pack into packets | Done ✓ P1 (3 kg into 25 g × 20, 50 g × 20, 100 g × 10), UX5 |  |
| R9 | F 14:31; S 08:09 | Variant size and pack weight confuse | Staff system | Products, Batches | Done ✓ P3 |  |
| R10 | F 16:26–18:54 | Find packed goods in Stock | Staff system | Stock | Done ✓ P2, NDE4 |  |
| R11 | F 19:16 | Check batch and expiry after packing | Staff system | Pack result, Stock | Done ✓ P1, P2, C9 |  |
| R12 | F 19:31–20:56 | Latest first | Staff system | Stock, movements, Batches, Orders | Done ✓ P5 |  |
| R13 | S 08:37–12:06; F 51:48 | SKU stays, batch number changes | Decision | Products, Batches | Blocked (Parth: structure). Names and suggested batch code Done ✓ P3 | D125 |
| R14 | F 21:29–23:52 | No farmers market on the website | Website | Every page | Done ✓ E51, E34; probe: 0 market words on Home at 3 widths |  |
| R15 | F 24:02–25:24 | One route, several pickup points | Staff system | Plan | Done ✓ M1, UX6, W1 |  |
| R16 | F 26:02–27:20 | Google Form import | Staff system | Pre-orders | Done ✓ UX7, W2 | Her real file is still to be tried |
| R17 | F 28:12 | Different products per market | Staff system | Plan | Done ✓ K2 |  |
| R18 | F 29:28–31:36, 34:29 | 10 in stock is 10 everywhere | API | Pre-orders | Done ✓ M2, K3 |  |
| R19 | F 33:59, 43:01; S 01:28 | Two cars at once, order crate and extra crate | Staff system | Load cars | Done ✓ M4, W4, UX-load |  |
| R20 | F 35:48–38:21 | Send, pre-order, lock, sell: could not follow | Staff system | Market day | Done ✓ M1–M8, W1–W6 |  |
| R21 | F 38:28–39:22 | Close day did not work | Staff system | Close day | Done ✓ M7, UX11, UX-close, W6 |  |
| R22 | F 39:33–40:22 | Low stock: take it off the form | Staff system | Pre-orders | Done ✓ K3, W2 |  |
| R23 | F 40:25–41:09 | Totals, share, corrections, late orders | Staff system | Check & share | Done ✓ K4, UX8, W2, W3 |  |
| R24 | F 41:09–42:54; S 00:00 | Crates, count what comes back, tally | Staff system | Load cars, Close day | Done ✓ M5, M7, W6 |  |
| R25 | F 44:58; S 03:26 | "Entered while the market day is locked" error | Staff system | Walk-in | Done ✓ M3, M5, NDE5 |  |
| R26 | F 46:07–46:53; S 04:37 | Day report: opening, sold, left, route, pickup point | Staff system | Close day | Done ✓ M8, W6 |  |
| R27 | F 47:24–48:21; S 05:57 | "Mindless and effortless" | Staff system | All | Done ✓ UX1–UX11 in budget, NDE1–NDE5 |  |
| R28 | S 07:42; F 49:20 | Market flow not clear to Amrita yet | Docs | Walkthrough | Done ✓ W1–W7 rehearsed | Guru shows it to her |
| R29a | S 15:17–15:23; F 56:26 | Images of the products in a carousel | Website | Home | Done ✓ fixed in TASK-28 (G2, E54, E55, E56). Was **Missing**: no carousel on Home (`before/home-1440.png`) | G2 |
| R29b | TASK-28 §4.1 | You may also like | Website | Product page | Done ✓ fixed in TASK-28 (G3, E57). Was **Partial**: "Goes well with", 4 links without picture, stock or add to bag (probe) | G3 |
| R29c | S 14:44; F 56:12 | "Scroll down, the reviews we add here" | Website | Home | Done ✓ fixed in TASK-28 (G4, E58). Was **Partial**: Reviews tab and Testimonials page exist, nothing on Home (`before/home-390.png`) | G4 |
| R29d | S 15:38; F 57:02 | Facebook and Instagram | Website, content | Dock, footer | Blocked (Amrita: the links). The buttons are there Done ✓ E32 | Placeholder links |
| R29e | S 15:42; F 57:10 | Contact and email | Website, content | Contact, footer | Blocked (Amrita: details). Page and dialog Done ✓ E33, E36 | Placeholders |
| R29f | S 15:44; F 57:15 | Our story, the founder and the shop | Website, content | Our Story | Blocked (Amrita: text and photos). Page Done ✓ E35 | Placeholders |
| R29g | S 15:54 | A little liveliness | Website | Home | Done ✓ fixed in TASK-28 (G1, G2, E52, E54). Was **Partial**: see the band and the carousel | G1, G2 |
| R29h | User, TASK-28 §4.2 | Dark-green band with scrolling text in the hero area | Website | Home | Done ✓ fixed in TASK-28 (G1, E52, E53). Was **Broken**: it scrolls, but jumps 10 px every loop (moves 2,026 px, repeats after 2,036), 34 px high, no pause, stands still and cut off under reduced motion, above the header (probe) | G1 |
| R29i | S 16:00; F 57:30 | Her pictures Monday or Tuesday | Website, content | All product pictures | Done ✓ fixed in TASK-28 (G5, unit tests). Was **Missing**: no place to put a photo without changing code | G5 |
| R30 | S 16:08–20:31 | Product master, one row per product | API, docs | Import | Blocked (Amrita: her list). Template Done ✓ A-TPL | Regression: task21d |
| R31 | S 16:38; F 58:01 | Resellers, own rates | Decision | — | Not in scope (Parth, F 58:21: later) |  |
| R32 | F 01:56, 57:59; S 17:18 | Prices per market | Decision | — | Blocked (Amrita: list, then Parth) D124 |  |
| R33 | S 14:16; F 55:44 | "As I mentioned last time, I don't want this" | Website | Home | Done ✓ gone: see below |  |
| X1 | F 37:07 | Phone with +91 refused | Staff system | Pre-order | Done ✓ K3 |  |
| X2 | F 41:09 | Total per customer next to the pickup point | Staff system | Check & share | Done ✓ K4 |  |
| X4 | F 35:17 | Few Sundays, many markets | Staff system | Market days | Done ✓ UX6, M2 |  |
| X5 | S 21:00–22:00; F 62:37 | Landing page picture by mail | Content | — | Blocked (Guru sends; new pictures in `landing/`) |  |
| X6 | S 22:45–23:03; F 64:15 | Go live soon; staff will test | Decision | — | Blocked (Parth: review, hosting) |  |
| X7 | F 40:56 | Few people forget: "I want this, can you add" | Staff system | Pre-orders | Done ✓ M2 (by hand), K3 |  |
| X8 | F 46:22; S 04:51 | Her staff have the same system | Staff system | Market on the phone | Done ✓ M9, UX9–UX11 |  |
| X9 | F 63:07 | Notes of the meeting | — | — | Blocked (Parth/Guru: on Drive) |  |
| P1 | Guru F 01:36 | "I will add an option to add the shipping charges" | Staff system | Order, Record payment | Done ✓ O3, O4 |  |
| P2 | Guru F 07:32; S 12:57 | "Extra taxes and those things will also be" on the invoice | Decision | Invoice | Blocked (Amrita: is she GST registered, and which rates; Parth). No tax line today; tax is accounting, not in scope | D129 |
| P3 | Guru F 08:34 | "Without payment also, to be paid later" | Staff system | Order, Dues | Done ✓ O5, UX1 |  |
| P4 | Guru F 10:53 | "I will make sure pending" | Staff system | Record payment | Done ✓ C3, UX2 |  |
| P5 | Guru F 11:21 | "Pending … shipping amount additional … still you can generate an invoice" | Staff system | Record payment | Done ✓ O4, W7 |  |
| P6 | Guru F 18:01 | "I will make sure it is there" (packed goods in Stock) | Staff system | Stock | Done ✓ P2 |  |
| P7 | Guru F 19:31 | "Click latest first" | Staff system | Lists | Done ✓ P5 |  |
| P8 | Guru F 21:32 | "It is updated, it will not come there" (market on the website) | Website | All | Done ✓ E51 |  |
| P9 | Guru F 32:41 | Several places on one day, one shared quantity | Staff system | Plan, Pre-orders | Done ✓ UX6, M2, K3 |  |
| P10 | Guru F 46:13–46:46 | Pre-orders and the pickup place in the day report | Staff system | Day report | Done ✓ M8, W6 |  |
| P11 | Parth F 22:07–22:39 | Market in sync with the same stock, hidden from the website | API, website | — | Done ✓ M8, C10, E51 |  |
| P12 | Parth F 47:20 | Easier screens for untrained staff | Staff system | Market | Done ✓ UX9–UX11, sweep |  |
| P13 | Parth F 50:50, 51:04 | SKU and batch named apart; talk about it with Guru | Staff system, decision | Products, Batches | Done ✓ P3 (names); structure Blocked (Parth) D125 |  |
| P14 | Parth S 22:51 | "I will do my system ready for the testing" | All | — | Done ✓ on this branch; Blocked (Parth: review and merge) |  |
| P15 | Guru S 13:06, 13:12 | Landing page changes and the font | Website | All | Done ✓ font E50; the rest is R29 |  |
| E1 | Email 1 | Never mark a payment received before it is | Staff system | Payments | Done ✓ C3, UX2 |  |
| E2 | Email 2 | 25, 50, 100 g; variant and weight; latest first; SKU review together | Staff system | Batches, Stock | Done ✓ P1, P3, P5; review Blocked (Parth) |  |
| E3 | Email 3 | The whole market flow, private and in sync | Staff system | Market | Done ✓ W1–W6, E51 |  |
| E4 | Email 4 | Show the whole workflow, not single screens | Docs | Walkthrough | Done ✓ W1–W7 |  |
| E5 | Email 5 | Landing page: market information, reviews, links, contact, story, products | Website | Home | Done ✓ fixed in TASK-28 (G1–G5). Was **Partial**: see R29. "Market information" is against Amrita (F 21:32): kept off | D128 |
| T19 | TASK-19 sketch, 17 items | Logo, cart, login, menu, Reviews, Insta, Facebook, Chat, quick links | Website | Header, dock, footer | Done ✓ E31, E32, E33 |  |
| T19b | TASK-19 C2.3 | Customer on a gift | Staff system | Gift, sample, damage | Blocked (Parth: D83, one new field). The name goes in the note Done ✓ M6 |  |
| T21 | TASK-21 | Our Story, Contact us, no market, no billing on the website | Website | All | Done ✓ E35, E36, E34, E37 |  |
| T21b | TASK-21 P3 | Email sign-up | Decision | Footer | Blocked (Parth: scope) |  |
| T23 | TASK-23 | Owner edits website text, reviews, founders in OPS | Staff system, website | Settings, Website | Blocked (Parth: approve `task/23-website-settings`) |  |
| T26 | TASK-26 report | Activity filter says "RawMaterialReceipt" | Staff system | Activity | Done ✓ fixed in TASK-28 (G6, C18, L2). Was **Partial**: technical names in the filter (code and screen) | G6 |
| T26b | D85 | 401 line in the browser console after a full reload | Staff system | — | Blocked (Parth: D85, harmless, changes sign-in) |  |

## What Amrita doesn't want (R33)

It is the **farmers market section on the website**.
- F 21:32–21:36, about the market: "I don't want it on the website, I said that last time." Guru: "It is updated."
- F 55:44–55:47, landing page on screen: "As I mentioned last time, I don't want this … I had told you to take that place out."
- F 56:22 (Parth's transcript), Guru right after: "either there was a thing by farmers market".
- TASK-21 (D86) removed it: the market section, the "Next market" tile, the market question and the market line in the band.

The transcript does not name it in the same sentence, so Guru should confirm it with her once (D128).
Gone on this build: no market word on Home at three widths, no market word or field on any page or answer (E34, E51).

## Font: Merriweather Sans, checked in three places

Every page, sheet and dialog at 390 and 1440: body, headings, buttons, prices, menu, footer, band, bag, Contact, checkout. No `font-geist` or `font-bricolage` in any CSS.

| Place | Texts checked | Old font in CSS | Result |
|---|---|---|---|
| Branch build `05db4f2` | 2,845 | none | pass |
| Live https://bns-shop.vercel.app | 2,909 | none | pass |
| `in-progress` `1022ed5`, built separately | 2,837 | none | pass |

No font fix is needed, so nothing goes to `in-progress` or to staging. The test is E50. (The first live try found an empty shop: the free API server was asleep and took 77 seconds to wake.)
