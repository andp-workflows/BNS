# TASK-12 Production readiness (BRD v1.2 §16) — verification report

Branch `task/12-production-readiness` from `origin/in-progress` (ee76679). Not pushed. No writes to `bhini_naturals` (read-only `migrate status` only).
No new features or business rules. All data synthetic; disposable databases dropped afterwards.

## STEP 0

- `prisma migrate status` on `bhini_naturals` (read-only): 23 migrations found, "Database schema is up to date!"
- Demo checkout `C:\temp\bhini-demo` on `ee76679`; API `/health` 200 and web `/login` 200 at the start of the task.

## Results

| ID | Status | Evidence |
| --- | --- | --- |
| E1 env validation | PASS | built API, `NODE_ENV=production` without `CORS_ORIGINS` → exit 1, `"CORS_ORIGINS" is required`; with 2 origins → starts, `/health` 200, listed origin allowed, other origin no allow header — api-log.md |
| E2 Swagger | PASS | production → `/api/docs` 404, log "Swagger Docs: disabled"; `SWAGGER_ENABLED=true` → 200, log shows the URL |
| E3 login throttle | PASS | 10 × 401 then 429 from one IP; `/users/me` and `/products` with a token still 200 |
| E4 error filter | PASS | unit `http-exception.filter.spec.ts` 3/3: 500 body "Internal server error", no stack; logger called with method, url and stack; LoggingInterceptor logs 5xx, not 4xx |
| E5 backup + restore | PASS | `backup:db` exit 0, no password in output; `BACKUP_KEEP=2` kept the newest 2 dumps, removed the oldest, left an unrelated file; `pg_restore` into a new DB: 29 tables, row counts equal |
| E6 golden path | PASS | bulk 10000 g → pack 40×25 g + 10×50 g + 10×100 g (unpacked 7500) → raw-material ref → market (sent 10, PENDING 2 + PAID 3, gift 1, return 4, close 0 unaccounted, collect ₹200 → market due 0) → DIRECT 2×₹180 part paid ₹100, invoiced, delivered (due 260) → WEBSITE unpaid dispatch 409, paid, dispatched. End: every lot = Σ movements (25 g 34, 50 g 10, 100 g 10); dues ₹260 = the one open part payment; dispatch 0/0/1/1; market 10/5/1/4/0; employee summary Staff {RM 1, PACKING 3, MARKET_ENTRY 4, PAYMENT_UPDATE 3, ORDER_PACKED 2}, Owner {BATCH_CREATED 1, MARKET_ENTRY 1} |
| E7 migrations | PASS | fresh DB: `migrate deploy` of 23 migrations, `migrate status` "Database schema is up to date!" |
| M1–M6 mobile 390×844 | PASS | 01–06 screenshots; 0 px horizontal overflow and no control cut off on login, market walk-in, stock movements, order form, payments collect, batch pack. No CSS change needed |
| R1 TASK01–11 e2e | PASS | 9/9, 8/8, 19/19, 7/7, 5/5, 7/7, 9/9, 12/12, 7/7, 10/10, 5/5 (TASK01 after the login-helper change, see notes) |
| R2 unit / tsc / lint | PASS | unit 221/221; API + web tsc 0; API lint 0 errors; web lint 1 old warning |
| R3 api build / web build | PASS | exit 0 / exit 0 |

**Totals: 11 PASS, 0 FAIL.**

## Fixes

| ID | Change |
| --- | --- |
| P1 | CORS origins from `CORS_ORIGINS` (comma list); required in production, dev default `http://localhost:5000`; `exposedHeaders` kept |
| P2 | Swagger mounted only when `NODE_ENV !== 'production'` or `SWAGGER_ENABLED=true`; startup log matches |
| P3 | `@Throttle` on POST /auth/login (10/min) and /auth/refresh (30/min); global 100/min unchanged |
| P4 | HttpExceptionFilter logs non-HttpException errors with method, url and stack; response unchanged. LoggingInterceptor logs 5xx in its error path |
| P5 | env validation: `CORS_ORIGINS` (required in production), `SWAGGER_ENABLED`, `BUSINESS_*`; `.env.example` commented; new `apps/web/.env.example` |
| P6 | `apps/api/scripts/backup.ts` + `backup:db`; `scripts` excluded from `nest build`; `backups/` and `*.dump` git-ignored |
| P7 | the 5 old API lint errors fixed with no behaviour change: 3 test matchers typed (`as unknown`), 1 unused test variable marked, `escapeCsv` parameter typed as the strings it already receives |
| P8 | no fix needed (all six screens fit) |

## Notes

- **TASK-01 test changed:** that suite logs in more than 10 times a minute, so the new login limit returned 429 in the first regression run. Its login helper now waits 61 s and retries once on 429 (timeout raised to 120 s). No app code changed for this.
- **Jest open handle:** the TASK-12 suite prints "Jest did not exit one second after the test run" (the spawned API processes are stopped; the warning is cosmetic, exit code 0).
- **Login limit behind a proxy:** per IP only works once Express `trust proxy` is set for the chosen hosting (D42, Parth).
- **Staff Dues CSV:** the Dues tab export is still available to Staff (D39).
