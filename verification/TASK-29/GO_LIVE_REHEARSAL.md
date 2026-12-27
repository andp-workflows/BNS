# Go-live dry run

27-12-2026, on the laptop, empty database `bhini_golive_rehearsal`, 60 made-up products, 4 made-up staff. Payment provider `none`, as on the first day. Script: `scripts/golive/rehearse.mjs`; it uses the real screens and files of `docs/GO_LIVE.md`. Nothing on the internet was touched.

**Result: everything worked, 97 seconds of computer time.** The database was deleted afterwards.

| Step | Computer | A person, roughly | Result |
|---|---|---|---|
| Database and all migrations | 4.8 s | | |
| API started | 3.1 s | | database connected |
| Owner created | 4.8 s | 2 min | a second Owner is refused |
| Staff system built and started | 7.7 s | | Owner signs in |
| User "Website" | 1.0 s | 2 min | |
| Website built and started | 7.6 s | | |
| Settings | 0.8 s | 3 min | |
| Products from the product master | 1.2 s | 5 min | 60 new, 0 problems |
| Opening stock from the count | 2.1 s | 5 min | 60 batches, 1,590 packets, equal to the count |
| Four staff users | 1.3 s | 4 min | |
| First market day | 33.0 s | 15 min | 2 cars, 6 pre-orders, ₹1,260 cash, no difference |
| Smoke test, read only | 28.2 s | 2 min | 43 of 43 |

The middle column is measured. The person column is an estimate, not measured. Not in it: making the accounts at the hosting, the domain (DNS can take hours) and filling the two Excel files.

## Smoke test
- Read only, on the dry run: 43 of 43. Nothing was created.
- With one order, on the demo: 44 of 44. The order arrived in the staff system and was cancelled.
- The order part refuses to run on a real address.

## Found and corrected
| Found | Now |
|---|---|
| The product master had no columns for approval and website, so 60 products would have to be switched on one by one | Two columns, with a choice list. The sample rows say PROVISIONAL and No, so a forgotten sample never shows on the website |
| The guide said **Create Staff User** and **New market day** | The real names: **Create Staff**, **Plan a market day** |
| The smoke test looked for a button that only the home page has | Works on the shop page |
| With a busy server the Owner read "Not permitted" on Users, Reports and Settings | It says the page could not be loaded, with **Try again** |

## Not rehearsed
The hosting itself: accounts, the blueprint `render.production.yaml`, domain, HTTPS, restoring a backup there. That needs Parth's choice.
