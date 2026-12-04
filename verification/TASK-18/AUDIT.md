# TASK-18 audit report (25 Nov 2026)

## 1. Verdict
- **Demo-ready: YES**, for the prepared walkthrough (rehearsal 10/10, data 15/15). Don't create a new market day in front of the client (see 4, item 1).
- **BRD: 87.1% built + tested (81 of 93 in scope)**, plus 5 blocked on people and **7 gaps**. Demo-able today: 80 of 93 (86.0%).
- **Connections: 264 of 264 passing** (79 live checks, 185 OPS web calls).
- **Pushed hash:** see the end of this report.

## 2. Open the demo
| | Address | Login (passwords in `docs/DEMO.md`) |
|---|---|---|
| Shop | http://localhost:5100 | none |
| Shop billing | http://localhost:5100/staff/login | `staff@demo.local` |
| OPS | http://localhost:5000 | `owner@demo.local`, `staff@demo.local` |

Restart: `scripts\demo\demo.ps1 stop`, then `start` (`reset` before `start` for clean data). Laptop only; phone access was not done (it needs a Windows Firewall opening).

## 3. Fixes
| Commit | Fix |
|---|---|
| efa552e | OPS on a phone: a long market name pushed Payments 46 px sideways and the "More" tab could not be tapped; stock import was 4 px too wide |
| 04e5f3b | OPS on a phone: the Dues filters were 31 px too wide |
| e68ebb9 | The API request log no longer holds searched names or mobile numbers (known issue S4 of TASK-17), with a unit test. Answers are unchanged |
| 75752cf | Billing: Clear is off while the bill is empty |
| 79fb063 | Example settings: `SHOP_DEMO` and `NEXT_PUBLIC_UI_GALLERY` were not listed |
| a4958d7, b39927e | New suite `task18.e2e` (5 tests) for BRD lines without their own API test |
| 454557c | The rehearsal fails on a console error |
| 28142bb | USER_GUIDE, UAT_CHECKLIST, DEMO, RUNBOOK and the old traces say which screens do not exist |

**Regression:** OPS 17/17 suites, 136/136, identical to TASK-17; `task18.e2e` 5/5 (first run 4 of 5: my test expected no "formula" field, OPS correctly answers "not configured"; the test was corrected and rerun); API unit 228 (227 + 1 new); shop unit 40/40, e2e 30/30; axe 72 screens, 0 serious or critical; typecheck, lint, palette and builds pass; OPS sweep 120 views, 0 differences. The sweep and the crawl ran on the branch builds; after them only tests, tools and documents changed, except 04e5f3b, which the sweep includes and which was checked on the demo.

**Data:** `bhini_naturals` was never written (counters 3688 / 466 / 11, unchanged). No `bhini_t17_*` or `bhini_t18*` database is left.

## 4. Still open
| # | Item | Size | Who |
|---|---|---|---|
| 1 | **OPS has no screen to send stock to a market, to record market gifts, samples, damage and returns, to enter or import pre-orders, or to choose the customer on a gift.** The endpoints exist and are tested; the demo data uses them. Seven BRD lines, four acceptance points (BRD 19). Earlier reports counted these as done; they checked API tests, not screens (`BRD_AUDIT.md`) | 1 to 1½ days | A&P, before go-live |
| 2 | Unpaid website orders hold stock until cancelled in OPS; contradicts D62's 30 minutes | ½ day | Amrita decides, A&P |
| 3 | Online card and netbanking are recorded as HDFC; contradicts D60 (UPI only until `ONLINE`) | ½ day with one migration | Amrita + Parth |
| 4 | Delivery area: D63 says all pincodes, the shop accepts 411 and 412 only | minutes (config) | Amrita |
| 5 | Delivery charge can't be recorded in OPS (D74) | 1 day | Amrita + Parth |
| 6 | The website's account has the whole Staff role (D66), and it appears as a person, "Website", in the employee work summary | 1 day for a narrower role; 1 hour to hide it | Parth |
| 7 | Customer page shows "₹ ₹410.00" (label and amount) | minutes | A&P, after the demo |
| 8 | K1: 401 messages in the OPS console on a full reload | 1 to 2 hours | A&P, after go-live |
| 9 | Not tried on a real phone, tablet or printer | 1 hour | Guru |
| 10 | The R01 to R93 coverage sheet was not found; the audit uses the 93 lines from the BRD text | minutes to compare | Guru / Parth, if they have it |

## 5. What to say in the client meeting
**Done and live in the demo:** OPS (products, batches, stock, orders, packing, dispatch, invoices, payments and dues, market billing, day-close, dashboard, reports, roles) and the website with checkout, tracking and 3-tap billing. **Say plainly if asked:** the screens for loading market stock, market gifts and returns, and pre-orders are the next piece of work.

**Waiting on Amrita:** product list, stock count, business details, staff list, words, photos and policies, delivery rule. Please confirm:
- D72: "You lock the market list, then the stall can sell. Closing it ends sales. Right?"
- D74, D63, D69: "Where do you deliver, and what do you charge?"
- D62, D76: "How long may an unpaid order hold stock?"
- D60, D67: "Online card payments: count them as HDFC?"
- D70, D71, D73, D75 (photos, sizes, customers by mobile, "No expiry")

**Waiting on Parth:** payment gateway, domain and hosting, the website account's role (D66), the git note below.

**Out of BRD scope:** OTP login, ratings and reviews, coupons, WhatsApp, courier, accounting, FEFO automation, offline billing. (BRD 8.2 names reviews, WhatsApp, courier, accounting, FEFO and offline; OTP and coupons are outside because BRD 1.1 excludes what is not listed.)

## 6. Git note for Parth
- PR 1 merged `in-progress` into `main` (6a94d53) before review. PR 2 then merged its revert into `in-progress` by mistake (2f16c1f). `in-progress` was restored (119c7dd) and `main` was reverted at Guru's request (27b6291), all with normal pushes.
- Checked today: `git diff 10cec87 2166bb8` is empty (nothing lost), and `git diff 2061196 origin/main` is empty (`main` is as before).
- **The trap described in the brief** (git counts the changes as already merged and reverted, so a new PR would bring nothing back) **was real and is already handled.** 2166bb8 merges `main`'s revert into `in-progress` and keeps every `in-progress` file. A simulated merge of `in-progress` into `main` today brings the whole release back, so **no "revert the revert" and no fresh branch is needed**: a normal new PR from `in-progress` to `main` works. Please still look at the PR's file list before merging.
- Don't use the Revert or Restore buttons on PR 1 or PR 2. Consider protecting `main`.

## 7. Push
Audit merge: `095602b`. This report is the commit after it, so the pushed hash is that commit's. Check with:

```
git rev-parse in-progress
git rev-parse origin/in-progress
git ls-remote origin in-progress
```
All three must be the same. The push needs the person to choose the GitHub account in the sign-in window.
