# TASK-27 report: client review of 25 December

Branch `task/27-client-review`, from `in-progress` `1022ed5`. Not merged, not on staging. Made-up data only.

## 1. Status per module

| Module | Working | Corrected now | Still pending | Depends on | Date |
|---|---|---|---|---|---|
| **Orders, invoices, payments** | Order to dispatch, PDF, Dues, exports | One page per order with one next step; **Save and confirm**; invoice before payment; shipping on the order, the invoice and in Dues, also added later; "not received yet" keeps amount and UPI and counts as unpaid; **Mark received**; bank transfer; UPI first; customers who pay after delivery | May a sent invoice change when shipping is added (D111)? | Parth or the accountant | On approval |
| **Products, batches, packing** | Bulk batches, expiry, stock per batch | Pack several sizes at once with a live preview; result names packets, batch and expiry and opens them in Stock; labels for product code, size, packet weight and batch code; suggested batch code; newest first everywhere | Product code and batch structure: options only, nothing built | Parth and Amrita; her product list | Decision week of 28 Dec; option B is 3 to 4 days |
| **Farmers market** | Whole day from plan to report | Cars and pickup points; product list per market with a file for the form; one shared stock, no overbooking; running low; Google Form import; corrections; check list and packing list; order and extra crates; handover, walk-in, gifts; closing with a count; day report in Excel. **Close day works** | Try it with her real form file; practice run with staff | Hosting; stock count; her form file | Practice Thu 31 Dec; market Sat 2 Jan |
| **Usability** | Phone and laptop, Owner and Staff | 11 tasks within their tap budget; every refusal has the way on; large targets and text for Staff; one set of words (`docs/GLOSSARY.md`) | Hindi or Marathi labels (D122), not built | Amrita | About 2 days per language |
| **Website, landing page** | Shop, checkout, pages; the font fix is live | A test that fails if market data ever appears on the website | Reviews, links, contact, story, pictures (`LANDING_PENDING.md`) | Amrita's content (28 to 29 Dec); Parth: TASK-23 | 1 day after the content; carousel 1 more day |

Every remark from the meeting (R1 to R32 and 6 more) is in `CHANGE_MAP.md` with its test.

## 2. What changed where
- **Website:** nothing a visitor can see. New test E51: no market days, pickup points or pre-orders in any page or answer.
- **Staff system:** everything else above. The database only got additions; existing data stays as it is.

**Good to know when reviewing**
- Loading a car or handing over takes the batch that expires first; Staff don't choose (D113).
- Staff can close their own car with a difference if they write why (D116).
- A handover has no undo yet (D119).
- The staff phone needs internet; without it it says so and stays signed in.

## 3. Blockers for 2 January
| Blocker | Who | By |
|---|---|---|
| Hosting: staging sleeps when unused, not usable at a stall | Parth | Tue 29 Dec |
| Production database with backups: the staging database expires around 3 Jan | Parth | Tue 29 Dec |
| Review of this branch | Parth | Wed 30 Dec |
| Product list, codes and prices | Amrita | 28 to 29 Dec |
| Opening stock count: batch, expiry, quantity | Amrita | Wed 30 Dec |
| One export of her real Google Form | Amrita | First answers |
| Staff logins, a phone with internet per car | Amrita, Guru | Thu 31 Dec |

Her Google Form can go out on Monday 28 December without this branch. If the first three are open on 30 December: run 2 January on her Excel and enter it afterwards.

## 4. Questions for Parth
1. **Product code and batch:** keep as is with one naming rule now, and add a product family in January? (`SKU_BATCH_OPTIONS.md`, my recommendation)
2. **Market design:** is the branch approved as shown in `WALKTHROUGH.md`? Points to confirm: D111 to D120.
3. **TASK-23** (reviews, founder pages, website settings): approve, so Amrita's content has a place?
4. **Hosting:** which plan and database for 2 January, and who pays?

## 5. Branch and demo
Branch `task/27-client-review`; the hash is in the final message and in `git log`.

The demo runs on this computer: staff system http://localhost:5270, website http://localhost:5370. Logins: `docs/DEMO.md`.
To start it again after a restart, in Git Bash: `cd /c/temp/bhini-src`, then
`DEMO_DB=bhini_t17_t27 DEMO_API_PORT=4270 DEMO_WEB_PORT=5270 DEMO_SHOP_PORT=5370 node scripts/demo/cli.mjs start`. With `reset` in place of `start` the data is fresh again (stop first).

## 6. Taps used and allowed
| Task | Used | Allowed |
|---|---|---|
| WhatsApp order, confirm, send the invoice | 7 | 8 |
| Record "not received yet" (UPI) | 3 | 4 |
| Mark it received | 2 | 3 |
| Add shipping | 3 | 3 |
| Pack 3 kg into 25 g and 50 g | 7 | 8 |
| Plan 2 Jan: 2 cars, 3 pickup points | 12 | 15 |
| Import the Google Form | 5 | 5 |
| Fix a pre-order | 4 | 5 |
| Hand over and take UPI (Staff phone) | 5 | 5 |
| Walk-in sale, cash (Staff phone) | 3 | 3 |
| Close the day for Car 1 (Staff phone) | 2 | 6 |

How they are counted: `UX_TASKS.md`.

## Tests
All on the branch, on throw-away databases.

| What | Result |
|---|---|
| API with a real database, 23 suites | 172 of 172 |
| API unit tests | 234 of 234 (the database suites are counted above) |
| Website unit tests | 38 of 38 |
| Website in the browser, with E50 (font) and E51 (no market data) | 33 of 33 |
| Farmers market day, M1 to M9 | 9 of 9 |
| Orders, packing, market lists (O, P, K) | 11 of 11 |
| Earlier client issues, C1 to C18 | 18 of 18 |
| Taps, words and dead ends (UX, NDE) | 18 of 18 |
| Client walkthrough, W1 to W7; demo walkthrough | 7 of 7; 10 of 10 |
| Every staff screen, 2 roles and 3 sizes, with axe | 198 views, no finding |
| Click every button and link (staff system and website) | 1,398 clicks, no finding (one idle search button found and fixed) |
| Types, lint, palette, builds of all three apps | clean |

Three expectations in older tests changed on purpose: UPI is listed first and Bank transfer is new (suite 18), "Nothing is left in Car 1" (NDE5),
and one made-up phone number that the new demo data also uses (E05).

Not tested: her real Google Form file, a real phone at a stall, and anything on staging.

