# Production readiness (BRD v1.2 §16)

Updated for TASK-13 (release candidate) on `task/13e-release-hardening`, 20 Nov 2026; first checked in TASK-12 (18 Nov 2026). Disposable databases and synthetic data only.
Evidence is in `verification/TASK-12/` and `verification/TASK-13/<WP>/` unless a path in the repo is given.

Status: **PASS** verified · **FAIL** verified broken · **BLOCKED** waiting on a named person · **NOT VERIFIED** not tested yet.

## Security

| Item | Status | Evidence |
| --- | --- | --- |
| Login, refresh-token rotation, logout, deactivated users locked out | PASS | TASK01 e2e 9/9; `verification/TASK-01/REPORT.md` A2–A8 |
| Roles: Owner vs Staff on every module, reports/exports Owner only | PASS | TASK01–13 e2e (403 checks per module); TASK13C C1: Staff 403 on the 10 new report routes; TASK13D D1/D4: settings and opening stock Owner only |
| Rate limits: login 10/min, refresh 30/min per IP, global 100/min | PASS | TASK12 E3; TASK13E E4a/E4b |
| Rate limits per real client IP behind a proxy (`TRUST_PROXY`) | PASS (code) · BLOCKED (Parth, value) | TASK13E E4a: with `TRUST_PROXY=loopback`, 10 failed logins from one client → 429 for that client only; E4b: unset = unchanged; E4c: invalid value refuses to start. The value depends on hosting (D42) |
| Refresh limit with several staff on one network | BLOCKED (Parth) | every full page load refreshes the token; 30 refreshes/min per IP is shared by everyone behind one shop IP (found in WP-E; D51) |
| API security headers | PASS | `helmet()` on every API response |
| Web security headers + CSP (P08) | PASS | WP-E E-S1: production build sends CSP, nosniff, Referrer-Policy, X-Frame-Options DENY, Permissions-Policy; 20 pages, invoice PDF download and 3 print views with 0 CSP errors; no `unsafe-eval` in production |
| Next.js security releases (P03) | PASS | Next.js 16.2.11 → 16.4.6 (≥ 16.4.5), React 19.2.4 → 19.2.9, eslint-config-next 16.4.6; builds, lint and mobile checks pass |
| Dependency audit (P04) | **ACCEPTED RISK (documented)** — 2 remaining, not reachable; revisit 2027-01-31 or at the Prisma 7 upgrade | TASK-13: 56 (6 critical, 31 high) → 3. TASK-16 (2026-11-22): a new `effect` advisory made it 4; the same-major override `effect@3: ^3.22.1` (`pnpm-workspace.yaml`) fixes both `effect` advisories (GHSA-38f7-945m-qr2g, GHSA-7589-6fvf-x4pw) → **2 left (1 high, 1 moderate)**. **`deepmerge-ts` <8 (high, GHSA-ggr8-5vv4-36mx, stack exhaustion on recursive objects)** — path `@prisma/client › prisma › @prisma/config`; used only by the Prisma **CLI** to merge our own `prisma.config` at `generate` / `migrate` time; the API runtime never loads it (checked: no `require` of `@prisma/config`, `effect` or `deepmerge-ts` in `@prisma/client/runtime`); no user input reaches it. Fix = deepmerge-ts 8 (major, inside Prisma) → wait for Prisma 7. **`uuid` <11.1.1 (moderate, GHSA-w5hq-g745-h8pq, buffer bounds in v3/v5/v6 when a `buf` is passed)** — path `exceljs › uuid`; exceljs only calls `uuid.v4()` without a buffer (`cf-rule-ext-xform.js`), so the vulnerable functions are never called. Fix = uuid 11 (major under exceljs). Mitigation for both: not reachable from requests; CLI runs only by the operator on the server. Evidence: `verification/TASK-16/audit-before.txt`, `audit-after.txt`; Prisma validate/generate and every e2e suite (`migrate deploy` on fresh DBs) pass with the override. |
| CORS limited to configured origins | PASS | TASK12 E1 |
| API docs (Swagger) hidden in production | PASS | TASK12 E2 |
| Errors do not leak internals | PASS | unit `http-exception.filter.spec.ts` |
| Secrets only in env, validated at start | PASS | `env.validation.ts` (adds `TRUST_PROXY`); TASK12 E1, TASK13E E4c |
| No secrets or real data in the repo | PASS | `git ls-files`: no `.env`, dumps or data files; `verification/` scanned before commit (WP-E report) |
| HTTPS | PASS (kit) · BLOCKED (Parth, host + domain) | `deploy/Caddyfile` (automatic HTTPS), `deploy/nginx.conf`; RUNBOOK §10, §12 (D41) |

## Data

| Item | Status | Evidence |
| --- | --- | --- |
| All migrations replay on a fresh database | PASS | 24 migrations (`app_settings` added in TASK-13) on every fresh test DB; TASK13D D5: `migrate status` up to date and `migrate diff` "No difference detected" |
| Live database migration state | BLOCKED (Parth, deploy) | `bhini_naturals` is at 23 migrations; migration 24 (`app_settings`) is applied at deploy with the RUNBOOK §13 plan (backup → migrate deploy → verify → restore to roll back) |
| Backup / restore / retention | PASS | TASK12 E5; TASK-16 restore drill: backup → restore into a new DB → 30 tables / 105 rows equal → API on it, Owner login 200 (`verification/TASK-16/restore-drill.md`) |
| Backup schedule and off-server copy | BLOCKED (Parth) | RUNBOOK §9; depends on hosting (D43) |
| Seed safety | PASS | `prisma/seed.ts` only creates products or fills empty fields |
| Opening-stock import | PASS (code) · BLOCKED (Amrita, data) | TASK13D D3/D4: dry run flags each error, confirm imports once, re-run imports nothing; the physical count is Amrita's (D50) |
| Real data loaded (products, customers, history) | BLOCKED (Amrita) · rehearsed | `docs/GO_LIVE_DATA_LOAD.md` (TASK-16 rehearsal on a disposable DB);  Product Master approval (D01) and import decisions (D04–D13, D44) |

## Operations

| Item | Status | Evidence |
| --- | --- | --- |
| Health check | PASS | `GET /health` |
| Request and error logging | PASS | `LoggingInterceptor`, filter |
| Env validation | PASS | both `.env.example` files document every variable (incl. `TRUST_PROXY`) |
| API build / web build | PASS | `nest build` 0, `next build` 0 on Next.js 16.4.6 (full regression, 20 Nov 2026) |
| Typecheck and lint (P24) | PASS | API and web `tsc` 0; API lint 0; web lint 0 warnings (the old orders-page hook warning fixed, P24) |
| Runbook, user guide | PASS | `docs/RUNBOOK.md`, `docs/USER_GUIDE.md` |
| Process manager / auto-restart | PASS (kit) · BLOCKED (Parth, host) | `deploy/ecosystem.config.js` (pm2), `scripts/deploy.sh`; RUNBOOK §12 — applied once the host is chosen (D41) |
| Release (P16) | PASS (PR open) | PR `in-progress → main` "Release candidate: TASK-01 to TASK-16 (BRD v1.2)", not merged — Parth approves |

## Business

| Item | Status | Evidence |
| --- | --- | --- |
| Order fulfilment takes stock out (batch + quantity per order) | PASS | TASK13A 12/12 (incl. race, double pack, website oversell, cancel-after-pack) |
| Market preparation totals (pre-ordered / sent / extra / short) | PASS | TASK13B 3/3 |
| Owner dashboard and §15 reports | PASS | TASK13C 6/6 + screen checks C-S1..C-S4 |
| Settings (business details, low-stock level) | PASS | TASK13D D1, D2, D7 |
| Golden path end to end | PASS | TASK12 E6 (orders now reduce stock: lots 34 / 8 / 9) |
| Stock and dues reconciliation | PASS | TASK12 E6, TASK13A A1/A9/A12, TASK13C C2/C5 |
| Regression TASK01–13 + TASK-15/16 | PASS | TASK-16 final: TASK01 9 · TASK02 8 · TASK03 19 · TASK04 7 · TASK05 5 · TASK06 7 · TASK07 9 · TASK08 12 · TASK09 7 · TASK10 10 · TASK11 5 · TASK12 9 · TASK13A 12 · TASK13B 3 · TASK13C 6 · TASK13D 5 · TASK13E 3 = **136/136** (17/17 suites); API unit 227 passed; typecheck, lint (incl. palette) and build pass for API, web and `@bhini/ui` (`verification/TASK-16/regression/summary.txt`) |
| UAT by the business | NOT VERIFIED (Amrita, Parth) · self-UAT PASS | TASK-16 self-UAT on synthetic data: every line PASS (`verification/TASK-16/self-uat.md`); business sign-off and in-person device/printer checks remain |
| Open business decisions | BLOCKED (Amrita) | `docs/DECISIONS_PENDING.md` (D01–D64; built defaults awaiting confirmation: D18, D19, D45–D50, D58; D64 = go live with OPS first, customer website after) |

## Mobile

| Item | Status | Evidence |
| --- | --- | --- |
| Staff screens at 390×844 after the Next.js upgrade: login, market walk-in, stock movements, order form, payments collect, batch pack, order packing | PASS | WP-E E-S2: 0 px sideways scroll, no control cut off; plus WP-B/C/D new screens at 390×844 |
| Real phones / browsers | NOT VERIFIED (Amrita) | emulated Chromium only; part of UAT |

## Summary

| Status | Count |
| --- | --- |
| PASS | 31 |
| ACCEPTED RISK (documented) | 1 — P04: 2 unreachable transitive advisories (Prisma CLI, exceljs), revisit 2027-01-31 |
| FAIL | 0 |
| BLOCKED | 9 — Parth: HTTPS, hosting / process manager, `TRUST_PROXY` value, refresh limit on a shared shop IP (D51), backup schedule + off-server copy, applying migration 24 at deploy, merging the release PR; Amrita: real data and opening-stock count, open decisions |
| NOT VERIFIED | 2 — UAT by the business (Amrita, Parth); real phones (Amrita) |

The code is ready for UAT and release review. Go-live needs the BLOCKED items above.
