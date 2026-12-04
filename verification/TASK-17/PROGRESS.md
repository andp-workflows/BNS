# TASK-17 progress (read first after any interruption)

Branch `task/17-shop` from `a135dee`. Brief: `C:\Users\gurur\Downloads\TASK-17_Bhini_Shop\TASK-17_Build_Shop_Overnight.md`. Design: `docs/design/shop/`.
Tooling outside the repo: `C:\temp\bhini-verify` (Playwright; use installed Chrome `channel: 'chrome'`), scratchpad `env.ps1` (puts node/pnpm on PATH). Write files with the Write tool: large shell heredocs fail to parse.

## WP-17.0 Setup
- [x] Laptop kept awake (`power-before.txt` has the old values)
- [x] Branch `task/17-shop` from `a135dee` (fetch needs a GitHub login this shell does not have; local `origin/in-progress` = `a135dee`)
- [x] PROGRESS.md
- [x] Baseline regression, all green → `baseline/summary.txt`
- [x] `design/` copied to `docs/design/shop/`

## WP-17.A Skeleton and shared parts
- [x] Scaffold, fonts, CSS port, PWA, shared parts, bag store

## WP-17.B Bridge
- [x] OPS client, catalogue, checkout, track, staff auth, billing proxy, unit tests

## WP-17.C Customer pages
- [x] Home, shop, product, checkout, order, account, policies, loading/error/live states, a11y, SEO

## WP-17.D Payments
- [x] Provider interface, demo, none, gateway stub

## WP-17.E Billing
- [x] Login, market day, billing steps, UPI, pay later, sign-out

## WP-17.F Demo
- [x] demo:reset, demo:start, demo:stop, DEMO.md

## WP-17.G Tests and QC
- [x] 1 unit
- [x] 2 e2e
- [x] 3 parity
- [x] 4 responsive
- [x] 5 a11y
- [x] 6 palette
- [x] 7 performance
- [x] 8 OPS regression + sweep

## WP-17.H Rehearsal
- [x] walkthrough.webm, screenshots, reset, stack left running

## WP-17.I Docs
- [x] PROJECT_STATE, DECISIONS, RUNBOOK, USER_GUIDE, UAT, contract, BRD trace, REPORT

## WP-17.J Merge and push
- [x] merge, quick check, FINAL.md
- [x] push `in-progress` (`a135dee..575ce99`), three hashes identical, `main` unchanged at `2061196`

## Findings that shape the build
- OPS walk-in sales are accepted only while a market day is LOCKED (stock locked in, selling). DRAFT and CLOSED refuse (409). The brief's "OPEN" = OPS LOCKED.
- Staff role can call everything the bridge needs, so the service account is EMPLOYEE.
- Order number = first 8 characters of the order id, as OPS shows it.
- OPS orders have no delivery-charge or address field: charge is ₹0 (demo rule); the address goes into the order notes.
- One payment per order (`POST /payments` again → 409); treat 409 + PAID as success.
- API throttle is 100/min per IP per endpoint; `TRUST_PROXY=loopback` + `X-Forwarded-For` keeps it per real client.
- Products with price 0 exist in the provisional list ("price not set"): never sold on the shop.
