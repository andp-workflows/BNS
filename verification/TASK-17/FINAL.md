# TASK-17 final report (25 Nov 2026)

## 1. Status
Built, tested, merged into `in-progress` (merge commit `2142878`), pushed on 25 Nov 2026 (normal push, `a135dee..575ce99`) and the demo is running. `main` was not touched (`2061196`).

After that push these three were the same, `575ce99be0aa97a6495d1e0caefb323e303ec4f2`. The commit that records this comes after it, so compare them with each other, not with that number:

```
git rev-parse in-progress
git rev-parse origin/in-progress
git ls-remote origin in-progress
```

## 2. Open the demo
| | Address | Login (passwords in `docs/DEMO.md`) |
|---|---|---|
| Shop | http://localhost:5100 | none |
| Shop billing | http://localhost:5100/staff/login | `staff@demo.local` |
| OPS | http://localhost:5000 | `owner@demo.local`, `staff@demo.local` |

Restart: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\demo\demo.ps1 start` (also `stop`, `reset`). The earlier `bhini_demo` logins from 24 Nov no longer work; the database was rebuilt. The 12-minute walkthrough is in `docs/DEMO.md`; its recording is `demo/walkthrough.webm`. Laptop only: a real phone can't open it.

## 3. Tests
Shop unit 40/40 · shop e2e 30/30 · axe 72 screens, 0 serious or critical · palette lock, typecheck, lint, build pass · OPS regression 17/17 suites, 136/136, 227 unit, identical to the baseline · OPS sweep 120 views, 0 differences · rehearsal 10/10 · after the merge: typecheck, unit 40/40, e2e smoke 10/10.

## 4. Design parity
78 of 78 lines present: 68 match, 10 with an explained exception (`design-parity.md`).

## 5. Decisions (built defaults, awaiting confirmation)
- **D65** The shop is a separate app on its own port and domain.
- **D66** The website's OPS account has the Staff role.
- **D67** UPI → UPI; card and netbanking → HDFC.
- **D68** Payment provider setting; no gateway yet; demo payments only against a local API.
- **D69** Words, policies, delivery rule: placeholders and a demo rule.
- **D70** Illustrations until photos arrive.
- **D71** Same name and category = one product with sizes; price 0 is not sold.
- **D72** A market sells only while LOCKED, as OPS works (the brief said the opposite).
- **D73** Customers matched by mobile number; the address goes into the order notes.
- **D74** Delivery charge ₹0: OPS orders can't hold one.
- **D75** Expiry year 2090 or later = "No expiry".
- **D76** Unpaid orders keep their units until cancelled in OPS.
- **D77** Short caching; OPS limits unchanged.

## 6. Known issues
Unpaid orders reserve stock (S1); one shop process only (S2); needs a proxy in front (S3); the OPS log shows searched mobile numbers (S4); a network drop during a stall sale needs a check in OPS before saving again (S5); text in square brackets (S6); not tried on a real phone (S7). Details in `REPORT.md`.

## 7. Still needed
- **Parth:** gateway, domain and proxy, service account on the server, request limits, release PR.
- **Amrita:** approved real products, photos, words and policies, market timings, delivery areas and charges, D71–D76.
- **Guru:** update the release PR text; try a real phone once hosted.

## 8. Put the laptop's power settings back (after the demo)
The old values are in `power-before.txt` (sleep 3 minutes, hibernate never, screen 3 minutes, on mains power).

```
powercfg /change standby-timeout-ac 3
powercfg /change hibernate-timeout-ac 0
powercfg /change monitor-timeout-ac 3
```

## "Done means"
- [x] `apps/shop` built, every design line present, exceptions explained
- [x] Customer flow end to end against OPS
- [x] Staff billing: 3-tap cash, UPI, Card, Pay later
- [x] Shop unit and e2e pass, axe clean, palette clean
- [x] OPS regression and sweep match the baseline
- [x] Demo rehearsed and recorded, `bhini_demo` reset, stack running, DEMO.md ready
- [x] Docs, decisions, BRD trace, REPORT.md
- [x] `in-progress` pushed and three hashes identical (`575ce99`); `main` untouched
- [x] This report written and printed
