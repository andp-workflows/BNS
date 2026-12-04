# Bhini Naturals OPS — release handover (TASK-16, 22 Nov 2026)

Branch `in-progress` on `origin` (hash in the PR). `main` untouched; Parth merges the release PR. All evidence uses synthetic data on disposable databases; `bhini_naturals` was never written.

## Ready (built and passing)
- **BRD v1.2 OPS scope** — 93 BRD lines traced (`verification/TASK-16/BRD_TRACE.md`): 78 built + tested, 7 built + UI-checked, 1 built with content pending, 5 blocked on people, 0 OPS gaps. The only gap is the customer-facing website (see "After go-live", D64).
- **Regression:** TASK01 9 · TASK02 8 · TASK03 19 · TASK04 7 · TASK05 5 · TASK06 7 · TASK07 9 · TASK08 12 · TASK09 7 · TASK10 10 · TASK11 5 · TASK12 9 · TASK13A 12 · TASK13B 3 · TASK13C 6 · TASK13D 5 · TASK13E 3 = **136/136** (17/17 suites); API unit 227 passed; typecheck, lint (incl. palette) and build pass for API, web and `@bhini/ui` (`verification/TASK-16/regression/summary.txt`).
- **UI:** one design system, role-based shell on phone / tablet / desktop, BillingPad (cash sale in 3 taps), prints and invoice PDF readable in black and white (`verification/TASK-15/`).
- **Safety:** scripts and e2e suites refuse the live database (`apps/api/src/common/db-guard.ts`).
- **Security:** P04 accepted risk — 2 unreachable transitive advisories, documented in `docs/PRODUCTION_READINESS.md`; everything else PASS or waiting on hosting.
- **Deploy kit:** `scripts/deploy.sh`, `deploy/` (pm2, Caddy, nginx), `.env.production.example` ×2, RUNBOOK §12–13. **Restore drill PASS** (`restore-drill.md`).
- **Go-live data load** rehearsed: `docs/GO_LIVE_DATA_LOAD.md`. **Self-UAT** all PASS: `self-uat.md`.

## For Guru, in person (about 15 minutes)
1. Real phone as Staff: log in, locked market day, one cash sale, one pay-later; Payments form with the keyboard open.
2. Real tablet as Owner: rail, pin sidebar, open an order.
3. Shop printer, black and white: packing sheet and one invoice PDF.
4. Open one CSV and one Excel export in Excel.
5. After hosting: confirm the next morning's backup file exists (and its off-server copy).

## Waiting on Amrita
| Item | Feeds into |
|---|---|
| Approve the Product Master (D01) | `apps/api/prisma/seed-data` → `prisma db seed` (GO_LIVE step 2) |
| Opening-stock physical count (D50) | Stock → Import opening stock template (GO_LIVE step 5) |
| Approval to load real data (D44); historical sheets + decisions D04–D13 | `import:history` (GO_LIVE step 6); Phase B product matching after D01 (D05) |
| Business details for invoices | Settings page (GO_LIVE step 3) |
| Staff list | Users & Roles (GO_LIVE step 4) |
| Receipt-book answers | receipt-book import decisions in `docs/DECISIONS_PENDING.md` |
| Confirm built defaults D18, D19, D45–D50, D58 | `docs/DECISIONS_PENDING.md` |
| Website go-live order (D64, with Parth); shop content, photos, policies | TASK-14 |
| Error colour / brand artwork (D52, D58) | `packages/ui` tokens, `docs/design/brand/` |

## Waiting on Parth
| Item | Feeds into |
|---|---|
| Host, domain, HTTPS (D41) | `deploy/Caddyfile` or `deploy/nginx.conf`; RUNBOOK §10, §12 |
| `TRUST_PROXY` value (D42) | `apps/api/.env` (`loopback` for a proxy on the same machine, `1` for one hop) |
| Off-server backup location and retention (D43) | RUNBOOK §9 (placeholder `rclone copy …`), cron / Task Scheduler line |
| Refresh limit on a shared shop IP (D51) | `@Throttle` on refresh in `apps/api/src/auth/controllers/auth.controller.ts` (one-line change) |
| Apply migration 24 at deploy | RUNBOOK §13 |
| Payment gateway and `ONLINE` mode (D59, D60) | TASK-14 |
| Review and merge the release PR | GitHub PR `in-progress → main` |

## Go-live steps (in order)
1. Parth: host + domain + HTTPS; server prerequisites (Node 24, pnpm 10, PostgreSQL client tools on PATH, pm2) — RUNBOOK §1, §12.
2. Production `.env` files from the two `.env.production.example` files — RUNBOOK §2.
3. Empty database → `prisma migrate deploy` → Owner — RUNBOOK §4 + `docs/GO_LIVE_DATA_LOAD.md` steps 0–1.
4. `SKIP_BACKUP=1 scripts/deploy.sh`, proxy from `deploy/`, health check — RUNBOOK §12.
5. Amrita's data: `docs/GO_LIVE_DATA_LOAD.md` steps 2–9.
6. Backup schedule + off-server copy — RUNBOOK §9; Guru's in-person checks; UAT sign-off (`docs/UAT_CHECKLIST.md`).

## After go-live (not required by the BRD OPS scope, or blocked)
- **Customer website (TASK-14 shop)** — BRD 8.1 / 19 lists a simple stock-aware website; OPS side done, storefront not built; about 4–6 working days plus content, gateway, domain (D64, D59–D63).
- WP-15C-2 (Orders panels, Customers tabs, Dispatch board, skeletons) — parked on local branch `task/15c2-route-components` (`2d7d40c`).
- K1: avoid the 401 console messages on full reload (pre-refresh the token in `apps/web/src/lib/api.ts`).
- Major dependency upgrades: Prisma 7 (clears `deepmerge-ts`), exceljs / uuid 11 — revisit 2027-01-31.
- Historical Phase B product matching (after the Product Master, D05).
