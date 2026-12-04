# TASK-13 WP-E — Release hardening

Branch `task/13e-release-hardening` from `in-progress` (736e79c, WP-A to WP-D merged). Synthetic data, disposable databases (dropped).
Coverage: P03, P04, P06 (code), P08, P16, P17, P24.

## Results

| ID | Status | Evidence |
| --- | --- | --- |
| P03 Next.js security | PASS | `next` 16.2.11 → 16.4.6 (published 9 Nov 2026; ≥ 16.4.5), `eslint-config-next` 16.4.6, `react` / `react-dom` 19.2.4 → 19.2.9; web build 0; E-S1 and E-S2 on the production build |
| P04 dependency audit | PASS (3 remaining) | `pnpm audit --prod` 56 → 3 (audit-before.txt, audit-after.txt). Fixed by updates within existing ranges (axios/follow-redirects, compression, joi, postcss, nanoid, sharp, source-map-js, brace-expansion) and same-major `overrides` in `pnpm-workspace.yaml` for packages NestJS 11 pins (express 5.3, multer 2.5, body-parser 2.4+, proxy-addr 2.0.8+, qs 6.16.1+, js-yaml 5.4.1+); `@nestjs/swagger` 11.4.6 → 11.4.8. **Remaining:** `effect`, `deepmerge-ts` (high) inside the Prisma CLI — fixed only in Prisma 7 (major); `uuid` (moderate) inside exceljs — fixed only in uuid 11 (major). Not upgraded under the patch/minor rule |
| P08 web headers | PASS | `next.config.ts` `headers()` for all routes: CSP as specified (`connect-src 'self'` + the API origin from `NEXT_PUBLIC_API_URL`), nosniff, Referrer-Policy, X-Frame-Options DENY, Permissions-Policy. E-S1 (production build): 20 pages, the invoice PDF download and the 3 print views, 0 CSP console errors; production CSP has no `unsafe-eval`. Loosened only in development (`unsafe-eval` and `ws:` for Next's dev server) |
| P06 trust proxy (code) | PASS · value BLOCKED (Parth) | `TRUST_PROXY` (validated; `.env.example`, RUNBOOK §10). `task13e.e2e.spec.ts`: E4a `loopback` → 10 failed logins from 10.0.0.1 then 429 for it while 10.0.0.2 gets 401; E4b unset → header ignored (unchanged); E4c invalid value → refuses to start |
| P24 lint | PASS | orders page hook warning fixed (run-once load through a ref, same behaviour); web lint 0 warnings, API lint 0 |
| Upgrade-forced change | PASS | eslint-config-next 16.4 adds `no-location-assign-relative-destination`: `lib/api.ts` keeps its full reload to `/login` after an auth failure (outside React, intended), with a scoped disable and reason |
| E-S2 mobile | PASS | 390×844 on the upgraded build: M1–M6 and the WP-A packing screen, 0 px overflow, no control cut off |
| Full regression | PASS | TASK01–13 e2e 136/136 (17 suites, fresh DB each), unit 222/222, API + web tsc 0, lint 0, API + web build 0 — `verification/TASK-13/test-summary.txt` |
| P17 evidence | PASS (4 files withheld) | `verification/` scanned: phones only the synthetic 90000xxxxx numbers, no real e-mail domains, no tokens/passwords/DB URLs. Withheld (real-data aggregates from the business workbooks, not names or phones, but real business figures): `verification/TASK-03/real-import-counts.md`, `verification/TASK-04/real-data-reconciliation.md`, `verification/TASK-03/REPORT.md`, `verification/TASK-04/REPORT.md` — git-ignored, kept locally |
| P16 release | PR | `in-progress` pushed; PR `in-progress → main` "Release candidate: TASK-01 to TASK-13" opened, not merged (Parth). No tag (v1.0.0-rc1 only if Parth asks) |

## Found during verification (reported, not changed)

- **Refresh limit and shared networks (D51):** the web app refreshes its token on every full page load. With the TASK-12 limit of 30 refreshes per minute per IP, staff behind one shop IP share 30 page loads a minute; the screen check hit 429 after about 30 loads. Clicking within the app does not reload, so single users are rarely affected. Not changed without Parth's decision.
- **Global limit:** the same per-IP sharing applies to the global 100 requests per minute per route (for example `/users/me` is read by the menu, header and page on each load).

## Files changed beyond the allowed list (forced)

- `pnpm-workspace.yaml` (pnpm `overrides` live there in this workspace), `apps/web/src/lib/api.ts` (new lint rule), `.gitignore` (the 4 withheld evidence files).
