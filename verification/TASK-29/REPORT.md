# TASK-29: leftovers finished, go-live kit ready

Branch `task/27-client-review`. Not merged, nothing deployed, staging unchanged.

## 1. The meeting of 25 Dec and Parth's email
76 points were checked one by one in TASK-28 (list: `../TASK-28/REPORT.md`). Short form:

| What was asked | Now |
|---|---|
| Order and invoice, send the bill before payment, shipping on both | ✓ |
| Pending keeps its amount, never counts as paid; UPI first; nothing chosen beforehand | ✓ |
| 3 kg into small packets; find them in Stock; latest first | ✓ |
| Product code stays, batch number changes | 🔒 Parth and Amrita (D125) |
| Market: one shared stock, products per market, several pickup points, two cars | ✓ |
| Google Form import, low stock, corrections, list for the group | ✓ (🔒 Amrita: one real export to try) |
| Load cars, sell on the phone, close the day, day report | ✓ |
| No farmers market on the website | ✓ |
| Home page: green band, moving products, You may also like, reviews place, font | ✓ |
| Photos, story, social links, contact, real reviews | 🔒 Amrita |
| Product list and prices, price per market | 🔒 Amrita |
| Tax lines on the invoice | 🔒 Amrita (D129) |
| Go live | 🔒 Parth: hosting |
| Customer on a gift, email sign-up, website settings (TASK-23) | 🔒 Parth |
| Resellers | later |

## 2. Fixed in this task
Details and tests: `LEFTOVERS.md`. The ones people will notice:
- No payment method is chosen beforehand.
- Dates are dd-mm-yyyy everywhere and never split over two lines.
- No system words such as DISPATCHED or HDFC on any screen.
- Every screen says what happened and what to do when the server or the internet fails. The Owner no longer reads "Not permitted" when the server is only busy.
- The search button on the market screens searches. The Reviews tab on phones covers nothing.

## 3. Go-live
Ready: `docs/GO_LIVE.md`, `render.production.yaml`, `scripts/smoke/live.mjs`.
Rehearsed on the laptop with 60 products: empty database to a closed market day in **97 seconds of computer time**, no errors (`GO_LIVE_REHEARSAL.md`).
Parth chooses: Render with Vercel (recommended, needs Render's Pro workspace for 7 days of backups) or one server in Mumbai; and the domain.

## 4. If hosting is not ready on 2 January
Print the market kit, run the market on paper, type the results in afterwards (`docs/MARKET_FALLBACK.md`). Rehearsed with 19 pre-orders in two cars: no difference, ₹3,220 cash and ₹2,770 UPI (`fallback/`).

## 5. Files for Guru
- `Downloads\Bhini_Quick_Cards.pdf`: four cards, A5, two sides each
- `Downloads\Bhini_Naturals_User_Manual_v2.pdf`: 52 pages; all button names were checked on the real screens
- `MESSAGES.md`: email to Amrita, WhatsApp and module list for Parth. Not sent
- `PHONE_TEST.md`: 10 minutes on a real phone

## 6. Tests
All on this branch, on made-up data. Two failures in the last round were real and are fixed (dates split over two lines in some tables); one was an old file name in a test.

| | Result |
|---|---|
| Types, lint and palette, unit tests (API 234, website 40) | ✓ |
| API suites | 23 of 23 files, 174 tests |
| Website suite | 40 of 40 |
| Staff system: earlier client points, market, TASK-27, daily tasks | 18, 9, 11 and 18; all passed |
| TASK-28 daily tasks, TASK-29 | 3 of 3, 9 of 9 |
| No dead ends: every screen with a failing server, no internet, no data | 10 of 10 |
| Accessibility and width sweep | 6 of 6 |
| Every button clicked: website, Staff, Owner, on phone and computer | 1,555 clicks, 0 findings |
| Smoke test with an order | 44 of 44 |
| Walkthrough and paper market rehearsed | 8 of 8, 3 of 3 |

The two table fixes came after the API and website suites and after the crawls had started; they touch only the staff system, whose suites were run again afterwards. Only the last one, in Dues, came after the Owner and Staff crawls.
Not tested: a real phone (`PHONE_TEST.md`) and the real hosting.

## 7. Open the demo
It is running now, with fresh data, from `C:\temp\bhini-src`.
- Staff system: http://localhost:5270 · Website: http://localhost:5370 · logins: `docs/DEMO.md`

Commit: the last one on `task/27-client-review` (see the end of the chat message for the hash).
