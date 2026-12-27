# Bhini Naturals OPS — Runbook

Two apps in one pnpm workspace: `apps/api` (NestJS + Prisma, port 4000) and `apps/web` (Next.js, port 5000).
Hosting is **OPEN (Parth)**. This runbook assumes one server or VM with a reverse proxy in front.

## 1. Prerequisites

- Node.js 24 (developed on 24.x)
- pnpm 10 (`corepack enable`; the repo pins `pnpm@10.33.2`)
- PostgreSQL 17 server, plus the client tools `pg_dump`, `pg_restore` and `psql` on PATH (needed for backups)

## 2. Environment variables

### API — `apps/api/.env` (template: `apps/api/.env.example`)

The API refuses to start if a required value is missing or invalid.

| Name | Required | Notes |
| --- | --- | --- |
| `NODE_ENV` | no | `development` (default), `production` or `test` |
| `PORT` | no | default 4000 |
| `DATABASE_URL` | yes | `postgresql://user:password@host:5432/bhini_naturals` |
| `JWT_ACCESS_SECRET` | yes | at least 32 random characters |
| `JWT_REFRESH_SECRET` | yes | at least 32 random characters, different from the access secret |
| `JWT_ACCESS_EXPIRES_IN` | yes | for example `15m` |
| `JWT_REFRESH_EXPIRES_IN` | yes | for example `7d` |
| `CORS_ORIGINS` | yes in production | comma list of web origins, for example `https://ops.example.com`. In development it defaults to `http://localhost:5000` |
| `SWAGGER_ENABLED` | no | API docs (`/api/docs`) are on outside production. Set `true` to show them in production |
| `TRUST_PROXY` | no | behind a reverse proxy: `loopback`, a hop count such as `1`, or a subnet list; unset = not trusted (§10) |
| `BUSINESS_ADDRESS`, `BUSINESS_PHONE`, `BUSINESS_EMAIL`, `BUSINESS_GSTIN` | no | invoice header fallback: the Owner's **Settings** page wins; a line prints only when set in one of them |
| `BOOTSTRAP_OWNER_NAME`, `BOOTSTRAP_OWNER_EMAIL`, `BOOTSTRAP_OWNER_PASSWORD` | only for `bootstrap:owner` | set for that one command, then remove |
| `BHINI_ALLOW_LIVE_DB` | only for one command on the live database | `1` lets `bootstrap:owner`, `prisma db seed` and `import:history` run against the database named `bhini_naturals`; without it they refuse (TASK-15 guard). Set it for that one command, then remove. Never set it for tests |
| `BACKUP_DIR`, `BACKUP_KEEP` | no | backup folder (default `./backups`) and how many dumps to keep (default 14) |

Never commit `.env`. Generate secrets with, for example: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.

### Web — `apps/web/.env.local` (template: `apps/web/.env.example`)

| Name | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | yes | public URL of the API, no trailing slash (for example `https://api.ops.example.com`). Read at **build** time: rebuild the web app after changing it |
| `NEXT_PUBLIC_SHOP_URL` | no | the customer website's address; shows **View website** in the OPS menu (TASK-19). Empty hides it. Read at build time |

## 3. Build

```
pnpm install --frozen-lockfile
pnpm --filter api exec prisma generate
pnpm --filter api build        # → apps/api/dist
pnpm --filter web build        # → apps/web/.next
```

## 4. First deploy (empty database)

Run from the repo root with the production `.env` in place.

1. Create the database (empty) in PostgreSQL.
2. Apply all migrations: `pnpm --filter api exec prisma migrate deploy`
   - Never use `prisma db push` and never edit an applied migration.
3. Create the one Owner account (refuses if an Owner already exists):
   set `BOOTSTRAP_OWNER_NAME`, `BOOTSTRAP_OWNER_EMAIL`, `BOOTSTRAP_OWNER_PASSWORD`, then run
   `pnpm --filter api bootstrap:owner`, then remove the three variables.
   - If the database is named `bhini_naturals`, the command refuses unless `BHINI_ALLOW_LIVE_DB=1` is set for that one command (the same applies to steps 4 and to `import:history`). This stops a script or test from writing to the live database by accident; e2e tests refuse it with no override.
4. Optional, product list: `pnpm --filter api exec prisma db seed`.
   It only adds products or fills empty fields; it never deletes, never changes prices or names, and creates no users.
   The list is PROVISIONAL until Amrita approves the Product Master.
5. Staff accounts are created by the Owner in the app (Users page).
6. The Owner fills **Settings** (business details for invoices, low-stock level).
7. Opening stock: the Owner imports Amrita's physical count with **Stock → Import opening stock** (template, dry run, confirm). Do not import unverified sheets.

## 5. Start

```
pnpm --filter api start:prod     # node dist/main, port 4000
pnpm --filter web start          # next start, port 5000
```

Run both under a process manager (systemd, pm2, NSSM on Windows, or the hosting platform's own) so they restart after a crash or reboot.
The API startup log prints the port and whether the API docs are on (`Swagger Docs: disabled` in production by default).

## 6. Health check

`GET /health` (no login) → 200 with `"status": "UP"` and `"database": "CONNECTED"`. It runs `SELECT 1`, so a 500 means the database is unreachable.
Point the hosting or uptime monitor at it.

## 7. Routine deploy (new version)

1. **Backup:** `pnpm --filter api backup:db` (exit code must be 0).
2. Pull the new commit, then `pnpm install --frozen-lockfile`, `prisma generate` and both builds (section 3).
3. **Migrate:** `pnpm --filter api exec prisma migrate deploy`, then `prisma migrate status` must say "Database schema is up to date!".
4. **Restart** API, then web.
5. Check `GET /health` and log in once as the Owner.

## 8. Rollback

1. Redeploy the previous commit (build + restart as above).
2. If the new version ran a migration or wrote bad data, restore the backup from step 7.1 **into a new database** (section 9), point `DATABASE_URL` at it, restart.
3. Keep the old database until the business confirms the restored one; never drop or overwrite it in place.

## 9. Backups

`pnpm --filter api backup:db` writes `BACKUP_DIR/bhini_<db>_<yyyyMMdd_HHmm>.dump` (pg_dump custom format) and keeps the newest `BACKUP_KEEP` dumps of that database.
It reads `DATABASE_URL` from the environment (or `apps/api/.env`), passes the password to `pg_dump` through `PGPASSWORD` only, prints no credentials, and exits non-zero on any failure.
Copy the dumps off the server as well (storage location is OPEN for Parth): after each run, copy the newest file from `BACKUP_DIR` to the off-server store (placeholder: `rclone copy <BACKUP_DIR> <remote>:bhini-backups` or the host's snapshot), keep 14 days there too.

`pg_dump` (and `pg_restore` for a restore) must be on `PATH` for the user that runs the backup; Windows PostgreSQL installs do not add `C:\Program Files\PostgreSQL\17\bin` by default. Check with `pg_dump --version` before scheduling. Without it the backup exits non-zero with `could not run pg_dump (... ENOENT)` (found in the TASK-16 restore drill, `verification/TASK-16/restore-drill.md`).

### Restore (always into a NEW database)

```
createdb -h <host> -U <user> bhini_naturals_restore_20261118
pg_restore --no-owner -h <host> -U <user> -d bhini_naturals_restore_20261118 backups/bhini_bhini_naturals_20261118_0200.dump
```

Then set `DATABASE_URL` to the new database, run `prisma migrate status` (must be up to date), restart the API and check `/health`.
Never restore over the live database.

### Schedule examples (daily 02:00)

Linux cron (`crontab -e` for the user that runs the app):

```
0 2 * * * cd /srv/bhini && /usr/bin/env pnpm --filter api backup:db >> /var/log/bhini-backup.log 2>&1
```

Windows Task Scheduler (run as the app's user, "Run whether user is logged on or not"):

```
schtasks /Create /TN "Bhini DB backup" /SC DAILY /ST 02:00 /TR "cmd /c cd /d C:\bhini && pnpm --filter api backup:db >> C:\bhini\backup.log 2>&1"
```

Check the log weekly; a failed run leaves a "backup:db failed: ..." line and a non-zero exit.

## 10. HTTPS and network

- Terminate HTTPS at the reverse proxy or hosting platform (OPEN for Parth); the apps themselves speak plain HTTP on 4000/5000 and must not be exposed directly.
- `CORS_ORIGINS` must list the exact public web origin(s), including `https://`.
- The login limit (10 per minute) and refresh limit (30 per minute) are per client IP. Behind a proxy every request appears to come from the proxy's IP unless `TRUST_PROXY` is set in the API `.env` (for example `loopback` when the proxy runs on the same machine, `1` for one proxy hop, or the proxy subnet). Unset = not trusted. The value is Parth's once hosting is chosen (D42).
- The refresh limit counts every full page load (the web app refreshes its token on load); several staff behind one shop IP share it (D51).
- Security headers come from `helmet` on every API response.
- **`TRUST_PROXY` by setup (TASK-16):** reverse proxy on the same machine (Caddy or nginx from `deploy/`) → `loopback`; exactly one proxy hop on another machine or a platform load balancer → `1`; no proxy (apps reached directly, not recommended) → leave unset. Never set a higher hop count than really exists: a client could then fake its IP with `X-Forwarded-For` and dodge the login limit (tested: TASK13E E4a–E4c).
- Request size: the proxy samples allow 2 MB bodies; the API itself accepts JSON bodies up to 100 KB (opening-stock CSV of about 1,500 rows). A bigger file is split into two imports.

## 11. Logs

The API logs every request (`METHOD url status - ms - ip`) and logs unexpected errors with the stack trace (`[Exception]`) and 5xx responses; clients only ever see "Internal server error". Keep the process manager's stdout/stderr.

## 12. Deployment kit (TASK-16)

Everything needed once Parth names the host (D41). Values never live in these files.

| File | Purpose |
| --- | --- |
| `scripts/deploy.sh` | Linux: backup → `pnpm install --frozen-lockfile` → `prisma generate` + both builds → `prisma migrate deploy` + `migrate status` → pm2 reload → health checks (`/health`, `/login`). `SKIP_BACKUP=1` only for the very first deploy. Never runs `db push`. |
| `deploy/ecosystem.config.js` | pm2: `bhini-api` (`apps/api/dist/main.js`, port 4000) and `bhini-web` (`next start -p 5000 -H 127.0.0.1`). `pm2 save && pm2 startup` once so both start after a reboot. |
| `deploy/Caddyfile` | Caddy with automatic HTTPS for the web and API hosts, 2 MB request limit, HSTS. |
| `deploy/nginx.conf` | The same with nginx (certbot certificates). |
| `apps/api/.env.production.example`, `apps/web/.env.production.example` | Placeholders for every production variable (§2). |

Windows host instead of Linux: run the same commands from `scripts/deploy.sh` in PowerShell, use NSSM or pm2 (`pm2-installer`) for the two services, and the Task Scheduler line in §9 for backups. Caddy runs on Windows too.

First deploy, in order: §4 (empty database, Owner, seed) → `SKIP_BACKUP=1 scripts/deploy.sh` → proxy → `docs/GO_LIVE_DATA_LOAD.md` for Amrita's data → §9 backup schedule.

## 13. Migration plan for the live database

`bhini_naturals` is behind the code: migration 24, `20261121000000_app_settings` (TASK-13 WP-D, the Settings table), is not applied yet. Any later migration follows the same steps. Nothing here is run until go-live; never against `bhini_naturals` from a laptop.

1. **Check:** `pnpm --filter api exec prisma migrate status` lists exactly the pending migration(s), and nothing else is unexpected (read-only).
2. **Backup:** `pnpm --filter api backup:db` → note the dump file name; exit code 0 is required.
3. **Stop writes:** stop `bhini-api` (`pm2 stop bhini-api`) so nobody saves during the migration.
4. **Apply:** `pnpm --filter api exec prisma migrate deploy` (never `db push`, never edit an applied migration).
5. **Verify:** `prisma migrate status` says "Database schema is up to date!"; start the API; `GET /health` is UP; log in as the Owner; open **Settings** (migration 24 adds it) and save the business details.
6. **Roll back if anything fails:** restore the step-2 dump into a **new** database (§9 Restore), point `DATABASE_URL` at it, redeploy the previous commit, restart. Keep the old database untouched until the business confirms.

Migration 24 only creates the `app_settings` table (no change to existing rows); every migration in this repo was replayed on fresh databases in each regression.

### 13a. Migration 25, `20261130000000_sale_unit_price` (TASK-21 WP-C): rehearse first

Migration 25 adds `unitPrice` to `sales` and `farmer_market_order_items` (nullable, additive) and **fills existing rows**: order-linked sales take their order item's price (exact); market sales and market order lines take the product's price **at migration time** (D90, the best value there is, since old market lines kept no price). Because it changes existing rows, rehearse it on a copy before the live run:

1. **Back up** the live database (`pnpm --filter api backup:db`) and **restore the dump into a new database** (§9 Restore), for example `bhini_rehearsal_<date>`. Point a shell's `DATABASE_URL` at the copy only.
2. **Before:** `pnpm --filter api check:sale-price > before.json` (read-only; figures only, no names).
3. **Migrate the copy:** `pnpm --filter api exec prisma migrate deploy`.
4. **After:** `pnpm --filter api check:sale-price > after.json`. Every figure under `same` must equal `before.json` (sale counts and quantities, pending amounts, market collections, order value). Under `after`: `salesNoPrice` and `itemsNoPrice` are 0, `orderSalesOff` is 0; note `marketValue` (past market sales valued at today's prices; record it in the go-live notes).
5. Open the copy in a test API: Reports → Sales by Product and the Daily Business Summary show a market value; Payments → Dues total equals before.
6. Only then run steps 1–5 of §13 on the live database, and run step 4 above against it once more (read-only) after the migration. Drop the rehearsal copy when done.

### 13b. Migration 26, `20261227000000_website_content` (TASK-23)

Additive only: it creates `site_content`, `media_assets`, `founders`, `gallery_images`, `reviews` and `faqs` and inserts the website defaults (today's `shop.config.ts` text with its `[From Bhini: …]` placeholders, one placeholder founder and four FAQs), so the website looks the same until the Owner edits it. No existing row changes; it follows the §13 steps. After it, open **Settings → Website** as the Owner.

**Pictures** (D95) are stored in the database (`media_assets.bytes`), so the §9 backups include them, a dump grows by the pictures' size (at most about 30 × 5 MB for the gallery plus 6 portraits), and nothing is kept on the server's disk. Serve through the API (`/public/media/:id`, cached a year) and the shop's `/media/:id`. If the volume grows, move them to object storage (S3/Cloudinary) before it matters.

### 13c. Migration `20261228000000_website_all_content` (TASK-30)

Additive only: `products.ingredients`, `products.howToUse`, `founders.morePhotoIds` and the empty table `product_photos`. No existing row changes and nothing has to be filled in: the website shows its defaults until the Owner saves a card. Apply and verify as in §13.

## 14. Customer website (shop, TASK-17)

A separate app; OPS runs without it. Do this after OPS is live (§4, §12).

1. **Service account** (D66): Owner in OPS → Users & Roles → Add: name "Website", role **Staff**, an email for it, a long random password (a password manager makes one). It is used only by the server.
2. **Settings:** copy `apps/shop/.env.production.example` to `apps/shop/.env.local` on the server and fill it.

   | Variable | Meaning |
   |---|---|
   | `SHOP_OPS_API_URL` | The OPS API as seen from the server, for example `http://127.0.0.1:4000` |
   | `SHOP_OPS_EMAIL`, `SHOP_OPS_PASSWORD` | The service account |
   | `SHOP_SESSION_SECRET` | 32 or more random characters; seals the order cookie. Changing it forgets the orders a phone remembers |
   | `SHOP_PAYMENT_PROVIDER` | `none` until a gateway is built (D68). `demo` is refused unless the API is on this machine **and** `SHOP_DEMO=1`; never set that in production |
   | `SHOP_PUBLIC_URL` | The shop's address, for the sitemap and link previews |
   | `SHOP_COOKIE_SECURE` | `1`. Use `0` only to test over plain http from another device |
   | `SHOP_FORWARD_CLIENT_IP` | `1` together with `TRUST_PROXY=loopback` in `apps/api/.env` (D77) |
   | `SHOP_OPS_WEB_URL` | The staff system's address. Old `/staff` and `/staff/login` links on the website redirect to its `/login` (TASK-21, D86); empty sends them to the home page. Staff sell only in OPS → Farmers Market |

3. **Build and start:** `pnpm --filter shop build`, then `pm2 start deploy/shop.ecosystem.config.js && pm2 save` (port 5100, this machine only, one instance).
4. **Proxy:** add `deploy/Caddyfile.shop` or `deploy/nginx.shop.conf` with the shop domain. The proxy must set `X-Forwarded-For` itself: without a proxy a visitor could fake the address the limits count.
5. **Check:** the home page shows products (they must be active, approved, website on, price above 0); place one small order; it appears in OPS as WEBSITE, UNPAID; cancel it in OPS.
6. **Content:** `apps/shop/content/shop.config.ts` (D69), then build and restart the shop.
7. **New version:** pull, `pnpm install --frozen-lockfile`, `pnpm --filter shop build`, `pm2 reload bhini-shop`. OPS is not touched. There are no shop migrations.

If OPS is down, the shop shows "We're restocking the shelves" and recovers by itself. Logs: `pm2 logs bhini-shop` (no personal data). The OPS API's request log hides searched names and numbers (`q=***`, TASK-18); it still shows record ids and client addresses, so keep it private.

The demo on a laptop is in `docs/DEMO.md`.
