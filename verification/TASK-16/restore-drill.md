# TASK-16 · Backup and restore drill

Date: 2026-11-22. Synthetic data only. Disposable databases only (`bhini_t13_verify` as the source, `bhini_t16_restore` as the restore target, dropped at the end). `bhini_naturals` was not touched. Script: `C:\temp\bhini-verify\drill16.mjs` (outside the repo).

## Steps and results

| # | Step | Command | Result |
|---|---|---|---|
| 1 | Seed the source with synthetic data | WP-15C seed through the API (products, batches, market days, orders, payments, invoice, dispatch, users) | done |
| 2 | Count rows (every table in `public`) | `select count(*)` per table | **30 tables, 105 rows** |
| 3 | Back up | `pnpm --filter api backup:db` (`BACKUP_DIR`, `BACKUP_KEEP=3`) | exit 0; `bhini_bhini_t13_verify_20261122_1838.dump` (104,255 bytes) |
| 4 | Restore into a **new** database | `createdb bhini_t16_restore` · `pg_restore --no-owner -d bhini_t16_restore <dump>` | exit 0 |
| 5 | Compare row counts | same query on the restored DB | **30 tables, 105 rows; tables that differ: none** |
| 6 | Point the API at it and log in | built API (`apps/api/dist/main.js`) on port 4200 with `DATABASE_URL` = the restored DB | `/health` UP + database CONNECTED; Owner login **200**, role ADMIN; 3 orders visible (source has 3) |
| 7 | Clean up | `DROP DATABASE bhini_t16_restore` | done |

Result: **PASS**.

## Finding (now in the RUNBOOK)

The first attempt failed with `backup:db failed: could not run pg_dump (spawnSync pg_dump ENOENT)`: `backup:db` calls `pg_dump` by name, so the PostgreSQL client `bin` folder must be on `PATH` for the user that runs the backup (Windows installs do not add it by default). RUNBOOK §9 now says so and shows how to check (`pg_dump --version`). The script itself exits non-zero with that message, so a scheduled run would show the failure in its log.

## Restore procedure

Written into `docs/RUNBOOK.md` §9 (Restore) and §13 (migration rollback): always restore into a **new** database, check `prisma migrate status`, point `DATABASE_URL` at it, restart, check `/health`, log in; never restore over the live database; keep the old one until the business confirms.
