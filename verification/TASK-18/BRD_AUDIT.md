# TASK-18 · BRD v1.2 audit (25 Nov 2026)

## Score
| | Lines | % of the 93 in scope |
|---|---|---|
| Built + tested | 81 | 87.1% |
| Built, not tested | 0 | 0% |
| **Gap** (the API is built and tested, but no OPS screen uses it) | **7** | 7.5% |
| Blocked on people | 5 | 5.4% |

- Demo-able today: **80 of 93 (86.0%)**. Not demo-able: the 7 gaps, the 5 blocked lines and 16-5 (backup is a server command, not a screen).
- The TASK-16 and TASK-17 traces said "0 functional gaps". That was wrong: they counted API tests and did not check that a screen calls each endpoint.

## The gap: preparing and reconciling a market day in OPS
Found by the connection audit: four endpoints have no caller in `apps/web`, and the git history shows they never had one.

| What staff can't do on a screen | Endpoint that exists and is tested | BRD lines |
|---|---|---|
| Send stock (product, batch, quantity) to a market day | `POST /farmer-market/market-stocks` | 10.3-3, 10.4-5, 10.4-6, acceptance list (BRD 19) |
| Record a gift, sample, damage or return at the market | `POST /farmer-market/market-movements` | 10.4-10, 10.4-11, acceptance list |
| Enter pre-orders, or import the form | `POST /farmer-market/orders`, `…/order-items`; the import is a server command | 10.4-2, acceptance list |
| Choose the customer on a gift or sample | `POST /inventory/stock-movements` accepts it; the form has no field | 10.5-3 |

What it means: creating a day, locking it, Market billing (Cash, UPI, Card, Pay later), dues, prints, preparation totals and day-close all work on screen, but only if stock was already sent to the day through the API. The demo data does that, so the prepared demo is not affected. **A new market day made on screen during the demo would have nothing to sell.** `docs/USER_GUIDE.md` (market steps) and `docs/UAT_CHECKLIST.md` describe these steps as if the screens existed, and `verification/TASK-16/self-uat.md` passed them on API tests.

Not built here: new screens are outside TASK-18 ("not new features", more than 30 minutes, OPS sweep must stay identical). Estimate: **1 to 1½ days** for the four forms with tests and the sweep, existing endpoints only, no migration.

## How it was checked
- The BRD text was read again. Every trace line was matched to its test, the body of each cited test was opened by a script and checked for what the requirement is about, and lines with thin evidence were read by hand. Then every endpoint was matched to the screens that call it. All cited tests passed in today's regression.
- Of the lines that were only "built" or "UI-checked" before, five had no API test: 10.1-9 (export shortcuts), 10.5-4 (customer notes), 10.5-5 (search), 10.15-2 (settings lists), 10.18-3 (no incentive formula). They now have tests in `apps/api/src/task18.e2e.spec.ts`. 10.4-9, 10.4-15 and 16-1 are covered by shop browser tests. 10.2-2 is tested for its fields; its content waits for Amrita.
- Evidence changed because the old citation did not cover the line: 10.2-1 (price: T07 E2 added), 10.4-3 (T11 E2 instead of T06 E7), 10.6-1 (T07 E5 and E7 instead of E1), 10.8-1 (UPI and HDFC: shop E16 added).
- **R01 to R93:** the original coverage sheet with those numbers is not in the repository, Downloads or Drive search. The audit uses the 93 lines taken from the BRD text. They are not proven to be the same numbering.
- Limit: a passing test shows the rule works on synthetic data. It doesn't replace Amrita's acceptance.

## Every line
Suites: T01 to T13E = the 17 OPS e2e suites · T18 = new · SHOP = `apps/shop/e2e/shop.e2e.mjs`.

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.1-1 | Dashboard: pending payments, customer-wise and market-wise | Built + tested | T11 E3, T08 E10 |
| 10.1-2 | Dashboard: batch stock by product, batch, expiry | Built + tested | T11 E3, T13C C3 |
| 10.1-3 | Dashboard: market day status, locked/unlocked, day-close | Built + tested | T11 E3, T06 E2 |
| 10.1-4 | Dashboard: extra stock carried, sold, returned, gifted, sampled, damaged | Built + tested | T13B B1, T11 E3 |
| 10.1-5 | Dashboard: day-close mismatch (stock and payment gaps) | Built + tested | T06 E8, T11 E3 |
| 10.1-6 | Dashboard: dispatch pending / packed / dispatched / delivered | Built + tested | T11 E3, T09 E5 |
| 10.1-7 | Dashboard: employee activity (who updated what) | Built + tested | T10 E5, T13C C2 |
| 10.1-8 | Dashboard: incentive summary by employee / product / batch | Built + tested | T10 E5, T10 E6 |
| 10.1-9 | Dashboard: export shortcuts | Built + tested | T11 E5, T18 A4 |
| 10.2-1 | Product: name, variant, price, active, website availability | Built + tested | T03 E1, T03 E2, T07 E2 |
| 10.2-2 | Product: basic info for ordering and website catalog (fields) | Built + tested | T03 E1, SHOP E01, SHOP E04 |
| 10.2-3 | Product connects to batch cards and stock movement | Built + tested | T03 E13, T03 A4 |
| 10.2-4 | Avoid duplicate products | Built + tested | T03 E1 |
| 10.2-5 | Real Product Master loaded | Blocked | Amrita: approved product list (D01, D44) |
| 10.3-1 | Finished stock by product / batch / expiry | Built + tested | T05 B3, T03 E13 |
| 10.3-2 | Stock movement to direct and website orders | Built + tested | T07 E9, T13A A1, T13A A10 |
| 10.3-3 | Stock movement to farmers market | **Gap** | Gap (no screen): the API moves stock to a market (T06 E3); no OPS screen calls it |
| 10.3-4 | Movements: sold, pending, gift, sample, damaged, returned | Built + tested | T06 E3, T06 E7, T05 B2 |
| 10.3-5 | User and time on movements | Built + tested | T05 B3, T05 B3 |
| 10.3-6 | Inventory exports | Built + tested | T05 B3, T05 B3 |
| 10.3-7 | Opening stock (code; the data waits for the count, D50) | Built + tested | T13D D3, T13D D4 |
| 10.4-1 | Create Market Day Sheet | Built + tested | T06 E1 |
| 10.4-2 | Import or entry of pre-orders | **Gap** | Gap (no screen): pre-orders come in only through a server command (`import:history`) or the API (T06 E9); staff have no form or import button |
| 10.4-3 | Customer-wise order view | Built + tested | T06 E9, T11 E2 |
| 10.4-4 | Product-wise consolidated quantity | Built + tested | T13B B1 |
| 10.4-5 | Extra stock carried | **Gap** | Gap (no screen): extra = sent − pre-ordered is calculated and shown (T13B B1), but neither number can be entered in OPS |
| 10.4-6 | Product, batch, expiry, quantity sent | **Gap** | Gap (no screen): "Quantity Sent" is shown in OPS, `POST /farmer-market/market-stocks` is tested (T06 E3), no screen calls it |
| 10.4-7 | Lock list before preparation | Built + tested | T06 E2 |
| 10.4-8 | Print-ready packing and checking sheet | Built + tested | T13B B3, T11 E1 |
| 10.4-9 | Fast staff entry during rush (3 taps) | Built + tested | SHOP E15, SHOP E16 |
| 10.4-10 | Record sold / pending / gift / sample / damaged / returned | **Gap** | Gap (no screen), partly: sold and pending work in Market billing; market gift, sample, damage and return (`POST /farmer-market/market-movements`, T06 E3, T12 E6b) have no screen. The general Stock Movements screen records them from the store, not from the stall |
| 10.4-11 | Returned stock after market | **Gap** | Gap (no screen): returned market stock can't be entered in OPS; a day with stock left closes only with an Owner note |
| 10.4-12 | Day-close reconciliation | Built + tested | T06 E8 |
| 10.4-13 | Pending payment visibility | Built + tested | T06 E7, T08 E7 |
| 10.4-14 | Market-day exports | Built + tested | T06 E8, T13B B3 |
| 10.4-15 | Staff-entry first, no customer QR | Built + tested | SHOP E15, T06 E5 |
| 10.5-1 | Customer name and contact | Built + tested | T02 1, T02 2 |
| 10.5-2 | Order history and pending payment history | Built + tested | T02 2, T02 6, T13C C5 |
| 10.5-3 | Gift and sample history | **Gap** | Gap (no screen), partly: the history is shown (T02 5), but the Stock Movements form can't choose the customer |
| 10.5-4 | Customer notes | Built + tested | T18 A2 |
| 10.5-5 | Search by name or contact | Built + tested | T18 A1 |
| 10.6-1 | Order sources: direct, market pre-order, website | Built + tested | T07 E5, T13C C6, T07 E7 |
| 10.6-2 | Customer, product, qty, source, payment, dispatch, invoice, history | Built + tested | T07 E2, T07 E4, T07 E6 |
| 10.6-3 | Website orders inside OPS, stock-aware | Built + tested | T13A A7, SHOP E07, SHOP E10 |
| 10.6-4 | View and export by source, status, date | Built + tested | T07 E5 |
| 10.7-1 | Invoice PDF, number, customer, items, payment link | Built + tested | T09 E1, T09 E3, T13D D2 |
| 10.7-2 | Invoice export / print, history | Built + tested | T09 E4 |
| 10.7-3 | Invoice follows the payment status rule | Built + tested | T09 E2 |
| 10.7-4 | Website: payment before dispatch | Built + tested | T07 E7, T08 E11, T13A A10 |
| 10.8-1 | Cash, UPI, HDFC, Pending | Built + tested | T08 E2, T08 E4, SHOP E16 |
| 10.8-2 | Paid status against the order | Built + tested | T08 E2, T08 E3 |
| 10.8-3 | Pending: name, contact, reference, amount, date, cleared | Built + tested | T06 E7, T08 E7, T08 E10 |
| 10.8-4 | Dashboard total pending | Built + tested | T11 E3 |
| 10.8-5 | Payment exports | Built + tested | T08 E12, T11 E5 |
| 10.9-1 | Order or market list ready for packing | Built + tested | T13A A1, T06 E2, T13B B3 |
| 10.9-2 | Product, batch, quantity packed | Built + tested | T13A A1, T13A A2 |
| 10.9-3 | Staff activity, status update, ready for dispatch | Built + tested | T09 E6, T13A A1 |
| 10.9-4 | Packing in activity summary | Built + tested | T10 E5, T13C C2 |
| 10.10-1 | Ready after packing; payment rule check | Built + tested | T13A A10, T08 E11 |
| 10.10-2 | Status pending / packed / dispatched / delivered; note | Built + tested | T09 E5, T13A A10, T07 E4 |
| 10.10-3 | Dispatch on dashboard; export | Built + tested | T11 E3, T09 E5 |
| 10.11-1 | Sales from all channels with product, batch, qty, payment, source | Built + tested | T13A A1, T06 E3, T13C C4 |
| 10.11-2 | Sales exports and visibility | Built + tested | T11 E5, T13C C4 |
| 10.12-1 | All listed reports and exports | Built + tested | T11 E5, T13C C6 |
| 10.12-2 | Excel / CSV | Built + tested | T05 B3, T11 E5 |
| 10.12-3 | Print views: prep, packing/checking, day-close | Built + tested | T13B B3, T11 E1 |
| 10.12-4 | Daily summary, stock attention, sales by product, customer history | Built + tested | T13C C2, T13C C3, T13C C4, T13C C5 |
| 10.13-1 | Owner access; user management | Built + tested | T01 1, T11 E1 |
| 10.13-2 | Staff: market, packing, payment, stock updates | Built + tested | T11 E2, T01 9 |
| 10.13-3 | User + time history for critical actions | Built + tested | T04 A1, T04 A2, T04 A3, T04 A4, T07 E6 |
| 10.13-4 | Real staff list | Blocked | Amrita: staff names, roles, mobiles, emails |
| 10.14-1 | Attention items on dashboard and reports (no alert engine) | Built + tested | T13C C3, T11 E3 |
| 10.15-1 | Company details for invoices | Built + tested | T13D D1, T13D D2 |
| 10.15-2 | Categories, payment modes, roles | Built + tested | T18 A3, T13D D1 |
| 10.15-3 | Real business details | Blocked | Amrita: address, phone, GSTIN, invoice wording |
| 10.16-1 | Batch card: product, number, expiry, planned, current, owner | Built + tested | T03 E4, T03 E11, T10 E3 |
| 10.16-2 | RM refs, employee history, movement history on the card | Built + tested | T10 E1, T03 A4 |
| 10.16-3 | Same product, several batches, not merged | Built + tested | T03 E13, T03 A3 |
| 10.17-1 | RM reference: batch, user, detail, qty/note, time | Built + tested | T10 E1, T10 E2 |
| 10.17-2 | Unpacked balance rules | Built + tested | T03 E5, T03 E6, T03 E7, T03 E8, T03 E13 |
| 10.18-1 | Activity: batch, RM, packing, stock, market, payment | Built + tested | T10 E5 |
| 10.18-2 | Employee / product / batch summaries | Built + tested | T10 E5, T10 E6 |
| 10.18-3 | No assumed incentive formula | Built + tested | T18 A5, T10 E5 |
| 10.18-4 | Incentive summary exportable | Built + tested | T10 E7, T18 A4 |
| W-1 | Website orders created in OPS; stock-aware | Built + tested | T13A A7, SHOP E07 |
| W-2 | Customer website: catalog, cart, ordering | Built + tested | SHOP E01, SHOP E02, SHOP E04, SHOP E05, SHOP E07, SHOP E10, SHOP E12 |
| 16-1 | Mobile-friendly; fast market entry; simple | Built + tested | SHOP E15, SHOP E22, SHOP E26, SHOP E27 |
| 16-2 | Secure login; roles | Built + tested | T01 4, T01 6, T12 E3, T13E E4a |
| 16-3 | HTTPS deployment | Blocked | Parth: host, domain, certificate (D41); the kit is ready |
| 16-4 | User + time history | Built + tested | T04 A1, T04 A6 |
| 16-5 | Basic backup / export | Built + tested | T12 E5 |
| 16-6 | Website pages for ordering | Built + tested | SHOP E06, SHOP E07, SHOP E22, SHOP E24 |
| 13-1 | Initial data from Bhini (products, stock, staff, history) | Blocked | Amrita: files and approval (D01, D44, D50); the load script is rehearsed |

## Blocked, with owners
| Line | What | Who |
|---|---|---|
| 10.2-5 | Approved product list (and the words and photos of 10.2-2) | Amrita (D01, D44, D69, D70) |
| 10.13-4 | Staff names, roles, mobiles, emails | Amrita |
| 10.15-3 | Business details for invoices | Amrita |
| 13-1 | Opening stock count, history and the approval to load real data | Amrita (D44, D50) |
| 16-3 | Host, domain, HTTPS | Parth (D41) |

## Out of scope, confirmed not built
FEFO automation, full BOM and automatic raw-material deduction, MRP, Tally / GST / accounting, WhatsApp API, customer QR dependency, offline cashier sync, courier integration, BI, multi-location and multi-company, external APIs, gateway charges, Google or third-party reviews (BRD 8.2, 18). Coupons, ratings and OTP login are not named in BRD 8.2; they are outside because BRD 1.1 excludes everything not listed.

## Decisions D52 to D77
Approved: D56, D57 (22 Nov 2026). Everything else below still waits.

| ID | Built now | Against the BRD or design? | Ask |
|---|---|---|---|
| D52 to D55, D58 | Palette states, text shades, phone tabs, one billing pad, traced logo | No | Amrita: logo artwork; the rest only a yes |
| D59, D68 | No gateway; demo or unpaid | No (BRD 13 lists it as an input) | Parth: which gateway? |
| **D60, D67** | **Contradicts D60:** D60 says "checkout offers UPI only until `ONLINE` is approved". The shop offers UPI, card and netbanking; card and netbanking are recorded as HDFC | Modes fit BRD 10.8, but online card money is mixed with the shop's HDFC machine in reports | Amrita + Parth: is HDFC right for online card and netbanking, or add `ONLINE`, or UPI only? |
| D61 | Stall UPI is a drawn placeholder QR plus "Payment received" | No: BRD forbids depending on a customer scan; nothing depends on it | Amrita + Parth: real UPI QR? **In the demo, say the QR is a picture** |
| **D62, D76** | **Contradicts D62:** D62's default is a 30-minute auto-cancel; nothing cancels unpaid orders | BRD silent | Amrita: how long may an unpaid order hold stock? |
| **D63, D69** | **Two defaults disagree:** D63 says all pincodes; the shop accepts only 411… and 412… | BRD silent; the design shows "Free delivery in Pune" | Amrita: delivery areas and charges? |
| D64 | The website is built, so it can go live with OPS or later | BRD 8.1 includes it | Amrita: together or later? |
| D65 | Separate app, own port and domain | No | Parth: domain |
| **D66** | Website account has the Staff role | Fits BRD 10.13 (Owner and Staff only). It is more than the website needs: Staff can also pack, dispatch, bill and read every customer. Owner-only areas refuse it (checked live: 403) | Parth: accept for launch, with a long password kept only on the server, or build a narrower role (about 1 day) |
| D70, D71, D73, D75 | Illustrations; same name = one product with sizes; customer matched by mobile; "No expiry" from 2090 | No | Amrita: confirm |
| **D72** | A market sells only while LOCKED | **Opposite of the TASK-17 brief, in line with the BRD** (10.4: lock the list before preparation, then sell) | Amrita: "You lock the market list, then the stall can sell. Closing it ends sales. Right?" |
| **D74** | Delivery charge ₹0 | BRD silent. OPS orders have no delivery line, so a charge can't be recorded | Amrita: is delivery free everywhere you deliver? If not, OPS needs a delivery line (about 1 day, Parth to approve) |
| D77 | Short caching; OPS limits unchanged | No | Parth: confirm |
