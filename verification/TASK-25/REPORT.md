# TASK-25 report: staging fixed end to end and client-ready (6 Dec 2026)

Brief: `TASK-25_Staging_Fix_and_Client_Ready.md`. Only `bhini_staging` with synthetic data was touched; `bhini_naturals` never. No new features. `task/23-website-settings` was not merged, pushed or deployed.

## Links
- Website: https://bns-shop.vercel.app
- Staff system: https://bns-ops.vercel.app
- API (wake-up): https://bhini-staging-api.onrender.com/health
- Client guide (no passwords): `docs/STAGING_LINKS.md`. Runbook: `docs/STAGING.md`.

## Result: 67/67 PASS on the live URLs
Playwright against the live sites, desktop 1440 and phone 390, after the final deploy (source `2a21ad0`, BNS `f5a8fad`). Full list: `screens/smoke.txt`; screenshots in `screens/` (no passwords visible).

| Area | Check | Result |
|---|---|---|
| API | `/health` 200; bad login 401; Owner login 200; Swagger off (`/api/docs` 404) | PASS (4) |
| Website | Home, Shop, Our Story, Contact, FAQs, 4 policy pages at 1440 and 390: HTTP 200, products shown (no "restocking"), no `[From Bhini`, no market wording, no `undefined`/`NaN`/"₹ ₹", no horizontal scroll | PASS (18) |
| Website | Search ("oil"); filter (Hair Care, in stock) + sort (price low to high); product page (sizes, stock line, add to bag); Contact dialog (sample email) | PASS (4) |
| Website | Demo order: bag → checkout (synthetic name, 90000 00010, 411045) → demo payment → confirmation "Paid" (₹235) → track order | PASS (2) |
| Staff system | Owner login and Dashboard, Products, Batches, Stock, Farmers Market, Orders, Payments, Invoices, Reports, Settings, Customers, Dispatch, Activity at 1440 and 390 (no login bounce, no bad text, no horizontal scroll) | PASS (26) |
| Staff system | The website order shows as **WEBSITE, PAID**; packed in OPS (confirm → packaging → mark packed with batch): Hair Oil 90 g stock 22 → 21; 3-tap cash sale on today's market day (Aundh Market); invoice PDF downloads (`%PDF`); Reports Excel downloads (`.xlsx`); "View website" opens the shop | PASS (6) |
| Staff system | Staff login: staff dashboard, no Users/Reports in the menu, `/users` shows "Not permitted" | PASS (1) |
| Quality | `X-Robots-Tag: noindex` on both apps; website `robots.txt` disallows all; titles "Bhini Naturals …", icons load, website link preview `og.png`; no console, CORS or CSP errors (K1 401 excluded) | PASS (6) |

Notes:
- The shop's stock line shows "In stock" above the low-stock threshold, so a pack from 22 to 21 does not change the wording; the stock drop was checked in OPS. The demo order is a synthetic "Synthetic Smoke Test" customer; it and the market sale stay in the staging data.
- Cold start: the shop waits up to 60 s and then shows the friendly "restocking" page; the OPS login button shows "Connecting to server…" while slow (in code; the API was awake during the run). No pinger was added.
- Not covered: Safari/iPhone (no WebKit on this laptop), the link-preview image as rendered by WhatsApp.

## What was wrong and what was fixed

| # | Problem | Fix | Commit (source `in-progress`) |
|---|---|---|---|
| 1 | The seed stopped because `pnpm` was not on PATH | `pnpm()` uses pnpm on PATH, else `BHINI_PNPM`, else the pnpm shipped next to Node; the seed installs dependencies on a fresh clone | `5c8d5cc` |
| 2 | The seed then failed at the Owner bootstrap: Prisma client not generated (`UserRole` missing) | Generated in BNS by hand; the seed now runs `prisma generate` itself | `b0a10fb` |
| 3 | `[From Bhini: …]` all over the staging website | Staging only (`STAGING=1` + `SHOP_DEMO=1`): neutral sample text ("Sample text (Bhini will add: …)", `hello@example.com`, `+91 90000 00000`, "Pune, Maharashtra (sample)", founder "The founder (sample)"); non-demo builds unchanged | `530e26d` |
| 4 | Nothing told the client payments are fake | Staging only: "Demo site: sample products, demo payments (no money moves)" first in the home top band (the pay page already says "Demo payment, no money moves") | `530e26d` |
| 5 | Round Instagram/Facebook buttons at the left edge covered page text on phones and tablets (and the footer logo) | Hidden below 1025 px (the footer has the same links); desktop unchanged | `530e26d` |
| 6 | Search engines could index the demo | Website on staging: `robots.txt` disallow all + `X-Robots-Tag: noindex`; OPS: always `noindex` | `530e26d` |
| 7 | On Vercel the staging flags never reached the build (Turborepo strict env), so fixes 3, 4 and the header did not appear | `turbo.json` declares `STAGING`, `SHOP_DEMO` for `build` | `2a21ad0` |
| 8 | `bns-shop` had `SHOP_OPS_PASSWORD=temp`, `SHOP_SESSION_SECRET=temp` | Guru pasted the seed's values into Vercel; redeployed by the BNS push | (dashboard) |

Checks on the code: shop typecheck, lint (palette), unit 38/38, staging build, OPS lint all exit 0.

Seed run: `bhini_staging` emptied, migrations applied, 32 products, markets, customers and website orders (synthetic). Owner and Staff logins work (200), a wrong password gets 401. The seed's local login/secret files were deleted afterwards (`apps/shop/.demo/bhini_staging*.json`, gitignored); BNS `git status` is clean.

## Repos
- Source `AndPWorks-parth/Bhini-Naturals-Clone` `in-progress`: `2a21ad0` plus the docs commit that adds this report (local = `origin/in-progress` = `ls-remote`, checked on every push).
- BNS `andp-workflows/BNS` `main`: synced to the same code; differs only in BNS's own README.
- `task/23-website-settings`: untouched (local only, not pushed, not on staging).
- **BNS README:** a commit made on GitHub (`0966b2b`, 4 Dec) emptied BNS's README (2,632 lines). Kept as it is (default; it is only the staging copy's README). Each sync keeps it. To restore it, take `README.md` from source `in-progress`.

## Dates and limits
- Database `bhini-staging-db`: created 4 Dec 2026 with the staging setup, so it **expires on about 3 Jan 2027** (Render free, 30 days; confirm the exact date on its Render page). Then upgrade, or recreate and reseed (`docs/STAGING.md`).
- The free API sleeps after 15 minutes idle: open the health link a minute before a demo.
- Sample data and demo payments only.

## What production still needs (for Parth; not done here)
1. Paid hosting: no sleeping API, a database that does not expire; a domain and HTTPS on it.
2. Off-server backups of the production database, tested restore.
3. A real payment gateway (or keep online payment disabled); never `STAGING` or `SHOP_DEMO` on production.
4. Real data from Amrita: product list, prices, opening stock count, website content and photos (no `[From Bhini …]` left).
5. A narrower role for the website service account (D66; today it is Staff).
6. The live database's migrations (25 and any later) run as in `docs/RUNBOOK.md` §13, after a backup.
7. UAT sign-off on staging (`docs/UAT_CHECKLIST.md`), including Safari/iPhone.
8. The release PR from `in-progress` to `main`, by Parth.
