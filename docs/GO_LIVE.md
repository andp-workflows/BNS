# Go live

Everything needed to put the real system on the internet, in order. **Prepared on 27-12-2026; nothing here has been applied.** It starts when Parth has chosen the hosting (D41) and approved the branch.
Rehearsed on a laptop with 60 made-up products: times and findings in `verification/TASK-29/GO_LIVE_REHEARSAL.md`.
Background: `docs/RUNBOOK.md` (operations), `docs/GO_LIVE_DATA_LOAD.md` (older rehearsals, history import), `docs/STAGING.md` (the demo copy).

## 1. Choose the hosting

What the system needs, whoever hosts it:

| Need | Why |
|---|---|
| Always on, never sleeps | At a market nobody can wait a minute for the first page |
| Region Singapore or Mumbai | Close to Pune |
| Daily backups kept **at least 7 days** | A mistake is often found days later |
| HTTPS and our own domain | Sign-ins and customer numbers |
| PostgreSQL 16 or 17, Node 24 | What it is built and tested on |

Four parts: the database, the API, the staff system (`apps/web`), the website (`apps/shop`).

| | Option A: Render + Vercel, paid plans (recommended) | Option B: one Linux server in Mumbai |
|---|---|---|
| What | The same setup as staging, so it is already proven | One virtual server (for example AWS Lightsail or EC2, region Mumbai) with everything on it |
| Plans | Render: **Pro workspace**, database `0.5c-1g`, web service `0.5c-512mb`. Vercel: **Pro** (Hobby is for non-commercial use) | A server with 2 CPU and 4 GB memory, plus the provider's snapshots |
| Price | Check the current price: render.com/pricing and vercel.com/pricing | Check the current price on the provider's page |
| Region | Singapore | Mumbai |
| Backups | Render restores to any moment of the last 7 days **in a Pro workspace; only 3 days in a Hobby workspace** | Our own: `backup:db` every night, copied off the server (RUNBOOK §9) |
| Who looks after it | Render and Vercel | We do: updates, restarts, disk space |
| Files ready | `render.production.yaml` | `scripts/deploy.sh`, `deploy/` (Caddy, nginx, pm2), RUNBOOK §12 |

Render's plan names and recovery days were read on its documentation pages on 27-12-2026.

## 2. Settings (environment variables)

Secrets are typed into the hosting dashboard only. Never in git, a file, a chat or a screenshot.
Make one with: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

### API (`apps/api`)

| Name | Needed | Production value |
|---|---|---|
| `DATABASE_URL` | yes | from the hosting's database (Render fills it) |
| `NODE_ENV` | yes | `production` |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | yes | two different random texts of 32 or more characters (Render makes them) |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | yes | `15m`, `7d` |
| `CORS_ORIGINS` | yes | the staff system's address, with `https://`, no slash at the end |
| `TRUST_PROXY` | yes on a server | Render: `1`. Caddy or nginx on the same machine: `loopback` (D42) |
| `PORT` | no | the hosting sets it; 4000 otherwise |
| `SWAGGER_ENABLED` | no | `false` |
| `IMPORT_MAX_ROWS`, `IMPORT_MAX_BYTES` | no | leave out (limits for Excel files) |
| `BUSINESS_ADDRESS`, `BUSINESS_PHONE`, `BUSINESS_EMAIL`, `BUSINESS_GSTIN` | no | leave out: the Owner fills **Settings** |
| `BOOTSTRAP_OWNER_NAME`, `BOOTSTRAP_OWNER_EMAIL`, `BOOTSTRAP_OWNER_PASSWORD` | once | only for step 3 below, then remove |
| `BACKUP_DIR`, `BACKUP_KEEP` | option B | the backup folder; `14` |
| `BHINI_ALLOW_LIVE_DB` | never | only for a database named `bhini_naturals`, for one command (RUNBOOK §2) |

### Staff system (`apps/web`): read when it is **built**, so build again after a change

| Name | Needed | Production value |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | yes | the API's address, no slash at the end |
| `NEXT_PUBLIC_SHOP_URL` | no | the website's address (shows **View website**) |
| `NEXT_PUBLIC_UI_GALLERY` | no | leave out |
| `ENABLE_EXPERIMENTAL_COREPACK` | Vercel | `1` |

### Website (`apps/shop`)

| Name | Needed | Production value |
|---|---|---|
| `SHOP_OPS_API_URL` | yes | the API's address |
| `SHOP_OPS_EMAIL`, `SHOP_OPS_PASSWORD` | yes | the user "Website" from step 4 |
| `SHOP_SESSION_SECRET` | yes | 32 or more random characters |
| `SHOP_PUBLIC_URL` | yes | the website's address |
| `SHOP_OPS_WEB_URL` | no | the staff system's address |
| `SHOP_PAYMENT_PROVIDER` | yes | `none` until a payment gateway is chosen (D68): orders arrive as not paid |
| `SHOP_COOKIE_SECURE` | yes | `1` |
| `SHOP_FORWARD_CLIENT_IP` | no | option B: `1`. Option A: `0` |
| `SHOP_OPS_TIMEOUT_MS` | no | leave out |
| `ENABLE_EXPERIMENTAL_COREPACK` | Vercel | `1` |
| `STAGING`, `SHOP_DEMO` | **never** | they switch on demo payments and sample text |

`NEXT_PUBLIC_PRODUCT_PHOTOS` and `NEXT_PUBLIC_SHOP_SAMPLE` are set by the build itself.

## 3. Order of work

The steps are written for option A. For option B follow RUNBOOK §4 and §12 instead of 1, 2 and 5.

1. **Database and API.** Render → New → Blueprint → the repository → path `render.production.yaml` → Apply. It creates the database, builds the API and runs the migrations before the first start. Type `CORS_ORIGINS` when it asks (the staff system's address; correct it later if the domain is not ready).
   Check: `https://<api>/health` shows `UP` and `CONNECTED`.
2. **Backups.** Render → the workspace is **Pro** → the database → **Recovery** shows a window of 7 days.
3. **The Owner.** Render → the API → **Shell**, with Amrita's own email and a password she chooses:
   ```
   BOOTSTRAP_OWNER_NAME='…' BOOTSTRAP_OWNER_EMAIL='…' BOOTSTRAP_OWNER_PASSWORD='…' pnpm --filter api bootstrap:owner
   ```
   It answers `Created Owner account for …`. It refuses when there is already an Owner.
4. **The website's own user.** The staff system must be up first (step 5), then: Users & Roles → name `Website`, role Staff, an email for it, a long random password. Put both into the website's settings.
5. **Staff system and website.** Vercel → Add New → Project, twice, from the same repository:
   - Root Directory `apps/web` or `apps/shop`, with **Include files outside the root directory** on
   - Install Command `pnpm install --frozen-lockfile`, Node.js 24, function region **Singapore (sin1)**
   - the settings from section 2, before the first build
   Build the staff system first, do step 4, then build the website.
6. **Domain and HTTPS.** Add the domains in Vercel (staff system, website) and Render (API); type the DNS lines they show at the domain's provider. HTTPS comes by itself. Then set the final addresses: `CORS_ORIGINS`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SHOP_URL`, `SHOP_PUBLIC_URL`, `SHOP_OPS_WEB_URL`, `SHOP_OPS_API_URL`, and build both again.
7. **`TRUST_PROXY` (D42).** `1` on Render. Check: sign in with a wrong password 11 times on one phone. That phone is asked to wait; another phone on mobile data can still sign in.
8. **Settings.** The Owner fills **Settings**: name, address, phone, email, GSTIN, low-stock level.
9. **Smoke test, read only.** From the laptop:
   ```powershell
   $env:SMOKE_OWNER_PASSWORD = Read-Host 'Owner password'; $env:SMOKE_STAFF_PASSWORD = Read-Host 'Staff password'
   ```
   ```powershell
   node scripts/smoke/live.mjs --readonly --api https://<api> --ops https://<staff system> --shop https://<website> --owner <email> --staff <email>
   ```
   Every line must say PASS. It opens every screen and creates nothing. It fails while placeholder text is still on the website; that is on purpose.
   Afterwards: `Remove-Item env:SMOKE_OWNER_PASSWORD, env:SMOKE_STAFF_PASSWORD`.

## 4. Load the real data, in this order

Real files stay outside the repository. Before each step on real data, make a backup: Render → the database → Recovery → **Create export** (option B: `pnpm --filter api backup:db`).

1. **Products.** Amrita fills `docs/templates/product-master.xlsx`. Owner: **Excel imports → Products** → choose the file → **Check file**. (Delete the two sample rows first. A product shows on the website only with **Approval** = APPROVED and **On website** = Yes.) Correct what it lists, check again, then **Import**. Nothing is saved before **Import**, and the same file twice adds nothing.
2. **Opening stock.** After her count. **Excel imports → Opening stock** → **Download template** (it has the product codes) → one line per batch with expiry date and quantity → **Check file** → **Import**. Compare the totals on **Stock** with the count sheet.
3. **Staff.** By hand, about a minute per person, so there is no import. Owner: **Users & Roles** → full name, email, first password (8 or more characters), Staff → **Create Staff**. Give the password in person. A forgotten one: **Reset password** in the same list. Someone who leaves: **Deactivate**. Which car a person takes is chosen on the phone at the market, not here.
4. **Customers (optional).** **Excel imports → Customers**. They also come by themselves with orders and pre-orders; people are matched by mobile number.
5. **First market day.** **Farmers Market → Plan a market day**: cars, pickup points, products; then the Google Form. Follow the quick card "Owner: market week".
6. **Another smoke test** (step 9 above), then one real order: Guru places it on the website and the Owner cancels it.

## 5. If something goes wrong

**The new version is bad, the data is fine.**
- Website or staff system: Vercel → the project → Deployments → the previous one → **Instant Rollback**.
- API: Render → the service → Events → the previous deploy → **Rollback**. Migrations only ever add, so the previous version works with the newer database.

**The data is wrong (a bad import, something deleted).**
1. Stop writing: Render → the API → **Suspend**.
2. Render → the database → Recovery → **Restore database** → a moment before the mistake. It makes a **new** database; the old one stays.
3. The API → Environment → `DATABASE_URL` → the new database's internal address → **Resume**.
4. Check `/health`, sign in, look at the last orders. Type in again what was entered after that moment.
5. Delete the old database only when the business has confirmed the new one.
   Option B: RUNBOOK §9, always into a new database.

**The market is today and the system is down.** `docs/MARKET_FALLBACK.md`.
