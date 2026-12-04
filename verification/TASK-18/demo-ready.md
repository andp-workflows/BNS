# TASK-18 · Demo readiness (25 Nov 2026)

**Demo-ready: YES**, for the prepared 12-minute walkthrough on this laptop. See "Avoid in the demo" in `docs/DEMO.md`.

| Check | Result | Evidence |
|---|---|---|
| Stack running: API 4000, OPS 5000, shop 5100 | PASS | `demo/data-after.txt` (after the final reset) |
| Logins: Owner and Staff in OPS, Staff at `/staff/login` | PASS | `demo/data-after.txt` |
| Rehearsal, 10 of 10 steps, no console errors in any step | PASS | `demo/walkthrough.txt`; the script now fails on a console error (454557c). OPS's known 401 on a full reload (K1) is the only message allowed |
| Products in all 6 categories | PASS | 32 products |
| "Only N left" and sold out | PASS | Henna 100 g 3, Lipstick Nude 5, Coconut Delight 6; sold out: Minty Salt Bar, Lipstick Rosewood |
| A market selling today (LOCKED, D72) | PASS | Aundh Market |
| Past orders in different states | PASS | unpaid, confirmed, dispatched, delivered |
| No test junk, no ₹0 price, synthetic people only | PASS | lowest price ₹60 |
| Click audit: shop, billing, OPS as Owner, OPS as Staff at 390 and 1440 | PASS after fixes | `crawl/`: 176 page views, 840 clicks, 77 links. First run: 41 reports, see below. Second run: 2 (the Dues filters), fixed in 04e5f3b and checked on the running demo (`screens/fix-dues-390.png`) |
| Phone on the same Wi-Fi (optional) | SKIPPED | It needs a Windows Firewall opening, a security setting not changed without the person, and cookies over plain http. Use a narrow window |

## What the first click run reported
| Report | Verdict |
|---|---|
| OPS `/payments` at 390: 46 px sideways on the list, 31 px on Dues, the "More" tab could not be tapped | Real. A long market name in a list box. Fixed (efa552e, 04e5f3b) |
| OPS `/stock/import` at 390: 4 px sideways | Real. Fixed (efa552e) |
| Billing "Clear" and "Clear sale" did nothing on an empty bill | Real, small. Now off while the bill is empty (75752cf) |
| OPS `/batches` "All" did nothing | Not a fault: it is the filter already in use |
| Customer page "Live orders ₹ ₹410.00" | Not broken: the label ends in ₹ and the amount starts with one. Cosmetic, left (see AUDIT.md) |
| One `/pay/…` page took over 45 s to go quiet | Did not happen again in the second run |

No 404, no 500, no console error, no `undefined`, `NaN` or `[object Object]` in either run. (K1 excepted.)

## Placeholders on purpose
`[From Bhini: phone]`, `[From Bhini: email]`, `[From Bhini: address]`, `[From Bhini: product description …]`, `[From Bhini: delivery areas, charges and timelines]`, `[From Bhini: returns and refunds policy]`, `[From Bhini: privacy policy and terms]`, `[Brand story from Amrita]`; illustrations instead of photos; the picture QR in billing.

## Choices recorded
- Audit, tests and builds ran in a separate copy with its own databases, so the client demo was not touched until the end.
- §1.3 says to run the rehearsal on the running demo at the start, and §0 says to reset it only at the end. A rehearsal uses up "Only 6 left", so it ran once on the demo, in §6: new builds, reset, rehearsal, then a second reset so the demo is clean for the client.
