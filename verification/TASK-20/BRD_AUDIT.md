# TASK-20 · BRD v1.2 audit, refreshed against the TASK-19 code (29 Nov 2026)

Same 93 lines and statuses as `verification/TASK-18/BRD_AUDIT.md`. Only the lines that changed are re-argued here; the full table below is the TASK-18 table with those lines updated.

## Score
| | TASK-18 (25 Nov) | TASK-20 (TASK-19 code) | % of 93 now |
|---|---|---|---|
| Built + tested | 81 | **87** | **93.5%** |
| Built, not tested | 0 | 0 | 0% |
| Gap | 7 | **1** | 1.1% |
| Blocked on people | 5 | 5 | 5.4% |

- Demo-able today: **86 of 93 (92.5%)**, up from 80. Not demo-able: 10.5-3, the 5 blocked lines, and 16-5 (backup is a server command).
- Of the 88 lines that can be built now, 87 are built and tested (98.9%).

## What changed (TASK-19 Farmers Market screens, tested by `apps/shop/e2e/market.e2e.mjs` M1–M7 on screen, plus the API suites)
| Line | Was | Now | Evidence |
|---|---|---|---|
| 10.3-3 Stock movement to farmers market | Gap | Built + tested | "Send stock to this market" (M3); T06 E3 |
| 10.4-2 Import or entry of pre-orders | Gap | Built + tested | "Add a pre-order" (M2); import still a server command (`import:history`), the "or" is met by entry |
| 10.4-5 Extra stock carried | Gap | Built + tested | sent − pre-ordered shown in Preparation by product after M2 + M3 (3 extra); T13B B1 |
| 10.4-6 Product, batch, expiry, quantity sent | Gap | Built + tested | batch chosen by hand with its expiry, quantity sent (M3) |
| 10.4-10 Sold / pending / gift / sample / damaged / returned | Gap | Built + tested | billing (M5) + "Gift, sample, damage or return" (M6: gift, damage, return); sample is the same form, API-tested (T06 E3) |
| 10.4-11 Returned stock after market | Gap | Built + tested | return the rest, close day, reconciles to 0 (M6, M7) |
| 10.5-3 Gift and sample history (with the customer) | Gap | **Gap, still** | the market gift form can't link a customer: the API has no field (D83, ½ day); the general Stock Movements form has no customer field either |

## Caveats
- The market-day e2e passed 7/7 on c5b7ee7; in the TASK-19 chain M7 failed only at sign-in (the OPS login limit). The test was fixed in c6dd61c and still has to be rerun at that commit (TASK-19 open item).
- Editing or cancelling a pre-order is not on screen (D84). The BRD asks for import or entry, not editing, so 10.4-2 counts as built.
- The website's Reviews tab and Testimonials page (TASK-19) touch the BRD exclusion of reviews (D79); see IMPACT.md C2.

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
| 10.3-3 | Stock movement to farmers market | Built + tested | TASK-19 screen "Send stock to this market" (market e2e M3); T06 E3 |
| 10.3-4 | Movements: sold, pending, gift, sample, damaged, returned | Built + tested | T06 E3, T06 E7, T05 B2 |
| 10.3-5 | User and time on movements | Built + tested | T05 B3, T05 B3 |
| 10.3-6 | Inventory exports | Built + tested | T05 B3, T05 B3 |
| 10.3-7 | Opening stock (code; the data waits for the count, D50) | Built + tested | T13D D3, T13D D4 |
| 10.4-1 | Create Market Day Sheet | Built + tested | T06 E1 |
| 10.4-2 | Import or entry of pre-orders | Built + tested | "Add a pre-order" (M2); T06 E9 (import, server command) |
| 10.4-3 | Customer-wise order view | Built + tested | T06 E9, T11 E2 |
| 10.4-4 | Product-wise consolidated quantity | Built + tested | T13B B1 |
| 10.4-5 | Extra stock carried | Built + tested | Preparation by product after M2 + M3; T13B B1 |
| 10.4-6 | Product, batch, expiry, quantity sent | Built + tested | M3 (batch chosen by hand, with expiry); T06 E3 |
| 10.4-7 | Lock list before preparation | Built + tested | T06 E2 |
| 10.4-8 | Print-ready packing and checking sheet | Built + tested | T13B B3, T11 E1 |
| 10.4-9 | Fast staff entry during rush (3 taps) | Built + tested | SHOP E15, SHOP E16 |
| 10.4-10 | Record sold / pending / gift / sample / damaged / returned | Built + tested | M5 (sale), M6 (gift, damage, return); T06 E3, E7 |
| 10.4-11 | Returned stock after market | Built + tested | M6, M7 (reconciles to 0) |
| 10.4-12 | Day-close reconciliation | Built + tested | T06 E8 |
| 10.4-13 | Pending payment visibility | Built + tested | T06 E7, T08 E7 |
| 10.4-14 | Market-day exports | Built + tested | T06 E8, T13B B3 |
| 10.4-15 | Staff-entry first, no customer QR | Built + tested | SHOP E15, T06 E5 |
| 10.5-1 | Customer name and contact | Built + tested | T02 1, T02 2 |
| 10.5-2 | Order history and pending payment history | Built + tested | T02 2, T02 6, T13C C5 |
| 10.5-3 | Gift and sample history | **Gap** | the market gift form can't link a customer (no API field, D83 ½ day); history display T02 5 |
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
