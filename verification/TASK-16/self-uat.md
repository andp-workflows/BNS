# TASK-16 · Self-UAT on `docs/UAT_CHECKLIST.md`

Run on 2026-11-22 on fresh disposable databases with synthetic data, as Owner and as Staff, through the API e2e suites and the browser checks (Playwright). Nothing was run against `bhini_naturals`.

Evidence keys: **T01…T13E** = API e2e suites (ids as in `verification/TASK-16/BRD_TRACE.md`; results in `verification/TASK-16/regression/` and `verification/TASK-15/closeout/regression/`), **SW** = screen sweep (`verification/TASK-15/closeout/sweep/sweep.json`, 20 routes × 390/834/1440 × Owner/Staff), **KB** = phone keyboard check (`closeout/keyboard`), **BP** = billing checks (`closeout/billing`, `closeout/extras`), **PR** = print and PDF checks (`closeout/prints`, `closeout/extras` P-TOTALS), **NAV** = shell checks (`verification/TASK-15/B`), **DR** = restore drill (`verification/TASK-16/restore-drill.md`), **GL** = data-load rehearsal (`docs/GO_LIVE_DATA_LOAD.md`).

Result: **PASS** · **IN PERSON** (for Guru: a real device, the shop printer or the real host; a few minutes each) · **FAIL**.

## Login and users
| Line | Result | Evidence |
|---|---|---|
| The Owner logs in and sees the Owner dashboard | PASS | T01 9; SW `/` owner (home-owner-*.png) |
| The Owner creates a Staff member; Staff logs in with their own password | PASS | T01 1 |
| Staff cannot open Users and do not see the Reports menu | PASS | T11 E1; NAV (Owner group hidden for Staff); SW `/users` staff |
| After deactivation the Staff member cannot log in or keep working | PASS | T01 4 |
| Ten wrong passwords in a minute block further tries | PASS | T12 E3; T13E E4a |

## Products
| Line | Result | Evidence |
|---|---|---|
| Owner adds product with size, price, pack weight; Staff sees it, cannot change price | PASS | T03 E1; T04 A1 |
| A switched-off product no longer appears when making an order | PASS | T07 E1 (inactive → 400); order form lists active only |
| Each size of an oil is its own product | PASS | T03 E5 (25 g / 50 g / 100 g children) |

## Batches, packing and raw materials
| Line | Result | Evidence |
|---|---|---|
| Bulk batch recorded; not sellable stock | PASS | T03 E4, E13 |
| Packing into sizes adds stock per size; bulk left shown | PASS | T03 E5, E6 |
| Packing more than the bulk left is refused clearly | PASS | T03 E7 |
| Raw material noted on a batch, shown on the batch card | PASS | T10 E1 |
| Batch card shows who made, owns and packed | PASS | T10 E3, E4 |

## Stock
| Line | Result | Evidence |
|---|---|---|
| Stock per size and batch; expired and expiring marked | PASS | T05 B3; T13C C3; SW `/stock` |
| Damage / gift / sample lowers stock, note where required | PASS | T05 B2; T06 E3+E4 |
| Movements show who, what, when | PASS | T05 B3 |
| Opening stock import: OK / warning / error per row; confirm adds only good rows | PASS | T13D D3, D4; GL step 3 |
| Same file twice adds nothing | PASS | T13D D4; GL step 3 |
| Low-stock level in Settings changes what shows as low | PASS | T13D D7 |

## Farmers market
| Line | Result | Evidence |
|---|---|---|
| Market day with date and venue; two venues same date | PASS | T06 E1 |
| Stock sent recorded; day locked before selling | PASS | T06 E2, E3+E4 |
| Market billing only on a locked day | PASS | BP D-LOCK |
| Cash sale in three taps; stall stock goes down | PASS | BP D-3TAP (1280), B-3TAP-834 |
| Two batches = two tiles with batch codes; nothing pre-picked; each lowers its own batch | PASS | BP D-2BATCH |
| Tile stops at stall stock; selling more is refused | PASS | BP D-OVERSELL, B-REFUSE (API 400 "Only 4 left…", stock unchanged) |
| UPI asks "Payment received"; Card (HDFC machine) saves as an HDFC card payment | PASS | BP B-UPI (UPI market 0 → 120); U-CARD (Staff at 390: HDFC market 0 → 120, stall soap 8 → 7; `verification/TASK-16/uat/`) |
| Pay later with phone in Dues as "Walk-in" + last 4; part amount due | PASS | BP D-LATER |
| Staff see prices and total in billing (D56); Staff home has no ₹ | PASS | BP pad-*.png; T11 E3 / SW `/` staff |
| Gifts, samples, damage, returns recorded | PASS | T06 E3+E4; T12 E6b |
| Close shows unaccounted stock; Owner closes with a note | PASS | T06 E8 |
| Market day, packing and day-close sheets print correctly | PASS (content) · IN PERSON (paper) | PR E-PRINT ×3; print once on the shop printer |
| Preparation by product: pre-ordered, sent, extra, short; short highlighted | PASS | T13B B1+B2; SW `/market-events` |
| The three sheets show Totals by product | PASS | T13B B3; PR P-TOTALS |

## Prints and invoice PDF
| Line | Result | Evidence |
|---|---|---|
| Prints have mark, name, sand rule, header band | PASS | PR E-PRINT ×4 |
| Invoice PDF: mark, Settings details, items table, Total and Due bold | PASS | PR E-PDF ×2; T13D D2 |
| Readable on a black-and-white printer | PASS (greyscale renders + contrast) · IN PERSON (paper) | PR `*-bw.png`, E-BW |
| Long sheets continue with headings repeated | PASS (CSS `thead` repeat; PDF header redraw) · IN PERSON (paper) | code + PR |

## Orders
| Line | Result | Evidence |
|---|---|---|
| Direct order; prices from the product list, cannot be typed | PASS | T07 E2 |
| Find orders by source, status, date, customer | PASS | T07 E5; T13C C6 |
| Order shows payment, invoice, dispatch status | PASS | T07 E4 |
| Website order cannot be dispatched until fully paid | PASS | T07 E7; T08 E11 |
| Order form shows available (stock − not yet packed) | PASS | T13A A6 |
| Website order beyond available refused; direct allowed with warning | PASS | T13A A7+A8 |
| After packing, Owner cancels and stock returns to the same batches; Staff cannot | PASS | T13A A9 |

## Payments and dues
| Line | Result | Evidence |
|---|---|---|
| Part payment → partial, shows due | PASS | T08 E3 |
| Paying more than the total is refused | PASS | T08 E4 |
| Dues per customer, including market amounts | PASS | T08 E10; T13C C5 |
| Collecting a pending market amount clears it | PASS | T08 E7 |
| Only Owner lowers a collected amount; history kept | PASS | T08 E5 |

## Invoices, packing and dispatch
| Line | Result | Evidence |
|---|---|---|
| Invoice once a payment is recorded; prints business details | PASS | T09 E2, E3; T13D D2 |
| Packed → ready → dispatched → delivered, each with who | PASS | T09 E5, E6; T12 E6c |
| Dispatch list pending / ready / dispatched / delivered | PASS | T09 E5; SW `/dispatch` |
| Packing asks batch + qty per product (two batches allowed); stock down on save | PASS | T13A A1 |
| Order shows the batches it was packed from | PASS | T13A A1; order detail "Packed from batches" |
| Invoices print Settings business details | PASS | T13D D2 |

## Employee activity
| Line | Result | Evidence |
|---|---|---|
| Per person: batches, packing, market entries, payment updates, orders packed | PASS | T10 E5 |
| Counts match what each person did | PASS | T10 E5, E6 |
| No money or incentive value (formula not set) | PASS | T10 E5 (counts only; D33) |

## Dashboard and reports
| Line | Result | Evidence |
|---|---|---|
| Owner dashboard: dues, stock warnings, market days, last closed market, dispatch | PASS | T11 E3 |
| Dashboard figures match the source pages | PASS | T11 E3 |
| Staff home without ₹ | PASS | T11 E3; SW `/` staff |
| Every report downloads as CSV and opens in Excel | PASS (CSV/XLSX generated and parsed) · IN PERSON (open one in Excel) | T11 E5; T05 B3 |
| Today's activity, work summary, extra carried | PASS | T13C C2 |
| Daily Business Summary matches the day | PASS | T13C C2; PR P-TOTALS |
| Stock Attention, Sales by Product, Customer History, Orders (all sources) | PASS | T13C C3–C6 |

## Navigation (TASK-15)
| Line | Result | Evidence |
|---|---|---|
| Computer: grouped menu; Staff without Owner group; name + Logout | PASS | NAV shell-*-1440.png |
| Tablet: icon strip; Pin full sidebar remembered | PASS | NAV shell-staff-834-pinned.png |
| Phone Staff tabs Home, Market, Packing, Stock | PASS | NAV shell-staff-390.png |
| Phone Owner tabs Dashboard, Orders, Market, Dues; Logout in More | PASS | NAV; SW |
| Phone tables as cards with labels (totals too) | PASS | SW 390 views |
| "Error:" box; expired dark label; status in words | PASS | TASK-15 C report checks 3–5 |

## Phone use (Staff)
| Line | Result | Evidence |
|---|---|---|
| Login, billing, stock movement, order, payment, packing fit without sideways scroll | PASS (emulated 390 px) · IN PERSON (real phone) | SW overflow 0 at 390; KB |
| Keyboard open: tabs step aside, field and Save visible | PASS (emulated) · IN PERSON (real phone) | KB 5/5 |

## Backup and recovery (Parth)
| Line | Result | Evidence |
|---|---|---|
| Backup runs on schedule, file appears | IN PERSON (on the real host, once scheduled) | command tested: T12 E5, DR |
| Backup restored into a new DB opens with the same data | PASS | DR (row counts equal, Owner logs in) |

## For Guru, in person (about 15 minutes)
1. Real phone (Android/iPhone) as Staff: log in, open a locked market day, one cash sale, one pay-later; type in the Payments form with the keyboard open.
2. Real tablet as Owner: open the rail, pin the sidebar, open an order.
3. Shop printer: print the packing sheet and one invoice PDF in black and white; check the table headings and totals read clearly.
4. Open one exported CSV and one Excel file in Excel.
5. After hosting is set up (Parth): confirm the scheduled backup file appears the next morning.
