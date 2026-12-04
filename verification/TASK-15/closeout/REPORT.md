# TASK-15 close-out — decisions, docs, database guard, full regression

Branch: `task/15-closeout` from `in-progress` @ `0112062` (WP-15A to WP-15E merged). Synthetic data only; every database used here was a disposable one (`bhini_t15r_*` for the e2e suites, `bhini_t13_verify` for the UI checks), dropped or reset after use.

## 1. Database guard (new)

**Why — the near-miss.** During WP-15E verification, a sample script was started without `DATABASE_URL`. Its first step (`bootstrap:owner`) then fell back to `apps/api/.env`, which names `bhini_naturals`. That script refuses when an Owner already exists, and two do, so **nothing was written**. A read-only query afterwards showed 2 Owners, no test accounts, and newest user 2026-11-14 (before this work). The guard makes this impossible by construction rather than by luck.

| Where | What it does |
|---|---|
| `apps/api/src/common/db-guard.ts` | `assertNotLiveDb(what)` resolves the URL Prisma will really use (`DATABASE_URL`, else `apps/api/.env`) and throws when the database is `bhini_naturals` (any case, query string ignored), unless `BHINI_ALLOW_LIVE_DB=1`. |
| `prisma/bootstrap-owner.ts`, `prisma/seed.ts`, `prisma/import-history.ts` | Call the guard first, before any query. On the production server the first Owner, the seed and the real import need `BHINI_ALLOW_LIVE_DB=1` for that one command (documented in `docs/RUNBOOK.md` and `apps/api/README.md`). |
| `apps/api/src/common/e2e-db-guard.ts` (jest `setupFilesAfterEnv`, both configs) | An e2e suite that is switched on (`TASKxx_E2E=1`) and the `test/` app e2e suite refuse `bhini_naturals` **with no override**. Unit tests and switched-off suites are unaffected. |
| Verify scripts (outside the repo: `C:\temp\bhini-verify\v13-lib.mjs`, `reset-db.ps1`) | Refuse when `DATABASE_URL` is missing (no silent `.env` fallback) or names `bhini_naturals`; the DB reset helper refuses to drop it. |

Tests (`src/common/db-guard.spec.ts`, 5): URL parsing; refusal (also mixed case and query string); disposable DB allowed and override only when exactly `1`; `.env` fallback is caught (the near-miss case); `bootstrap-owner.ts` run as a child process against `bhini_naturals` exits non-zero with "bootstrap-owner refused" before connecting. Checked by hand as well: `TASK06_E2E=1` against `bhini_naturals` fails with "e2e tests refused" even with `BHINI_ALLOW_LIVE_DB=1`; `prisma/seed.ts` with no `DATABASE_URL` refuses via the `.env` fallback.

## 2. Decisions (`docs/DECISIONS_PENDING.md`)

| ID | Decision | Status |
|---|---|---|
| D52 | Error / blocked states: ink with white text + icon; form errors sand-100 box, sand-700 border, "Error:" prefix | Built (TASK-15 spec) |
| D53 | Text in deep shades only; light shades are fills with ink text | Built |
| D54 | OPS phone tabs per role (Staff: Home, Market, Packing, Stock; Owner: Dashboard, Orders, Market, Dues) | Built |
| D55 | One shared `BillingPad` for the market stall and the shop | Built |
| D56 | Staff see prices and the bill total in billing; D38 "no ₹" = Staff home screen only (D38 row updated) | **Approved 2026-11-22** |
| D57 | Billing never auto-picks a batch; one tile per batch with its code (as D46) | **Approved 2026-11-22** |
| D58 | Logo: traced mark + name in the display font until original artwork is supplied | Built default |
| D59–D63 | TASK-14's D51–D55 (gateway, `ONLINE` mode, gateway UPI QR, auto-cancel window, delivery), renumbered because TASK-13 already used D51; mapping noted in the file | Pending, as in TASK-14 |

## 3. Docs

- `docs/USER_GUIDE.md`: "Finding your way" (sidebar groups, tablet rail, phone tabs per role, cards on phone, colours); market billing replaces walk-ins (tiles per batch, Charge, Cash / UPI / Card / Pay later, 3-tap cash sale); prints and invoice PDF; dashboard stock labels.
- `docs/UAT_CHECKLIST.md`: market billing (7 lines), prints and invoice PDF (4), navigation per tier (6), phone keyboard.
- `docs/RUNBOOK.md`, `apps/api/README.md`: `BHINI_ALLOW_LIVE_DB`.
- `PROJECT_STATE.md`: TASK-15 summary, guard, decisions D01–D63, regression line.

## 4. Full regression (fresh disposable DB per e2e suite)

| Check | Result |
|---|---|
| API e2e TASK-01 … TASK-13E (17 suites) | **136 / 136** (9 · 8 · 19 · 7 · 5 · 7 · 9 · 12 · 7 · 10 · 5 · 9 · 12 · 3 · 6 · 5 · 3) |
| API unit | 227 passed (222 + 5 guard tests) |
| Typecheck: API, web, `@bhini/ui` | pass |
| Lint: API, web (incl. palette check), `@bhini/ui` | pass |
| Builds: `nest build`, `next build` | pass |
| TASK-15 sweep: 20 routes × 390/834/1440 × Owner/Staff | **120 / 120** (axe serious/critical 0, no overflow, touch sizes) |
| TASK-15 keyboard (5 forms) + market panels at 390 | 6 / 6 (see note) |
| TASK-15 billing (WP-15D checks) | 8 / 8 |
| TASK-15 prints and PDF (WP-15E checks) | 15 / 15 |

TASK-14 has no suites in this repository (it is the separate shop project).

**Note — one check adjusted, then rerun.** In round 1 the market-panel check (`C-MARKET-390`) failed with "past right edge: Soaps (synthetic)", page overflow 0 px. That control is a BillingPad category chip inside its own sideways-scrolling chip row (`overflow-x: auto`), which the check, written in WP-15C before the pad existed, did not allow for. The check now skips controls inside a sideways scroller that itself fits the screen; the rerun passed (`keyboard/run-log.txt`; round 1 kept in `ui-run-round1.txt`). No app code changed for this.

Evidence: `regression/` (summaries), `sweep/` (`sweep.json`, logs, Market Events screenshots only — the other 114 are unchanged from WP-15C's set in `verification/TASK-15/C/screens/`), `keyboard/`, `billing/`, `prints/`.

## 5. Push

`in-progress` pushed to `origin` as a fast-forward; `main` not touched (see the closing message for the remote check).

## 6. TASK-16 Phase 1 additions (2026-11-22, after the push of `0b0c152`)

The close-out above was committed and pushed before TASK-16 arrived (local, `origin/in-progress` and `ls-remote` all `0b0c152`). TASK-16 §3 asked for some evidence this report did not yet have; it was added in a follow-up commit:

| Check | Result | Evidence |
|---|---|---|
| Sweep rerun with console capture: 20 routes × 390/834/1440 × Owner/Staff, all 120 screenshots kept | 120 / 120: axe serious/critical 0, horizontal overflow 0 at every width, touch targets ≥ 44 px at 390, no off-palette colour (palette check + screenshots), synthetic data only. **Console: only the expected `401 (Unauthorized)` resource messages (known issue K1); no JavaScript or page errors** | `sweep/sweep.json` (route, role, width, screenshot, consoleErrors, axe, overflow), `sweep/screens/` |
| UPI sale (Staff, 1280) | PASS — recorded as UPI (Owner's Daily Business Summary: UPI market 0 → 120), stall stock 8 → 7, Owner and Staff see 7 | `extras/phase1-extras.json`, `extras/upi-*.png` |
| More than available | PASS — tile disabled at 4 of 4; the walk-in endpoint (Staff) refuses 5 with 400 "Only 4 left at this market for … batch SYN-OIL-A"; stock unchanged | `extras/oversell-tile-834.png`, json |
| Cash sale in 3 taps at 834 | PASS — soap 7 → 6 | `extras/cash-saved-834.png` |
| Card (HDFC machine), Staff at 390 | PASS — HDFC market 0 → 120, stall 8 → 7 | `verification/TASK-16/uat/` |
| Print totals = screen | PASS — Totals by product in all 3 sheets = `product-totals` (what the market page shows); Daily Business Summary print = `/reports/daily-summary`; invoice PDF "Total Rs. 1,420.00" = the order | `extras/phase1-extras.json` |

### Known issues

- **K1 — 401 messages in the browser console on a full page load.** The access token is kept in memory only (by design, TASK-01); after a full reload the first API calls go without it, get 401, the app refreshes the token once and repeats them. Users see nothing; in-app navigation does not do it. Removing the noise means pre-refreshing in `apps/web/src/lib/api.ts` (auth code) — not changed on release day; listed for after go-live.

### Commits (TASK-15, on `in-progress`)

- `9ddb42e` feat(ui): @bhini/ui design system package and /_ui gallery (TASK-15 WP-15A)
- `062986e` Merge WP-15A design system into in-progress
- `d9143bd` feat(web): OPS shell with role-based navigation and real brand mark (TASK-15 WP-15B)
- `f8c46c6` Merge WP-15B OPS shell into in-progress
- `e9b6d96` chore: normalise line endings (LF in repo and working tree)
- `d92410b` style(web): move every screen to the Bhini palette and lock it (TASK-15 WP-15C)
- `d426eb3` feat(web): phone-ready tables, status pills, error pattern, primary buttons (TASK-15 WP-15C)
- `db663cf` fix(ui): keep the focused field and Save visible on phone with the keyboard open (TASK-15 WP-15C)
- `f7e7229` fix(ui): label table footer rows (Totals) in phone card view (TASK-15 WP-15C)
- `c810cff` docs(verification): TASK-15 WP-15C report and evidence (synthetic data)
- `5681daf` Merge WP-15C OPS screens into in-progress
- `7d9eed9` feat(web): BillingPad replaces the market walk-in panel (TASK-15 WP-15D)
- `96710ea` Merge WP-15D BillingPad into in-progress
- `4033b4a` feat(api): prints and invoice PDF in the Bhini style (TASK-15 WP-15E)
- `0112062` Merge WP-15E prints and invoice PDF into in-progress
- `59c3e71` chore: TASK-15 close-out - database guard, decisions D52-D63, docs, regression
- `0b0c152` Merge TASK-15 close-out into in-progress
