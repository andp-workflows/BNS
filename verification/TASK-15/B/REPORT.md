# TASK-15 · WP-15B — OPS app shell and navigation

Branch: `task/15b-ops-shell` from `in-progress` @ `062986e` (WP-15A merged). Synthetic data only (disposable DB `bhini_t13_verify`, fresh for each run; e2e suites each on their own fresh DB).

## What changed

| Item | Where |
|---|---|
| New OPS shell on `@bhini/ui` `AppShell`: desktop sidebar 256 px (groups **Sell / Make / Ship / Owner**, active item leaf-200 + leaf-700 + 3 px sand-500 bar, user + Logout at the bottom); tablet 72 px icon rail with labels, pinnable to the full sidebar (remembered per browser); phone top bar (mark, page title, account button) + **bottom tabs by role** + "More" sheet | `apps/web/src/components/layout/AppShell.tsx` |
| Navigation model: one list for every tier (the old Sidebar and Header each had their own list; the desktop sidebar was missing Invoices) | `apps/web/src/components/layout/nav.ts` |
| Removed (replaced by the above) | `components/layout/Sidebar.tsx`, `components/layout/Header.tsx` |
| Unchanged: auth gate and redirect to `/login` | `components/layout/AppLayoutWrapper.tsx` |
| Login: split layout on desktop (leaf-700 panel, leaf pattern, logo); logo above the form on phone. Same fields (`#email`, `#password`), same call, same messages | `apps/web/src/app/login/page.tsx` |
| **Real Bhini Naturals mark** (supplied by the user) traced to a vector; it replaces the placeholder leaf drawn in WP-15A in `Logo`, favicon, PWA and Apple icons | `packages/ui/src/brand.tsx`, `brand-mark.ts`, `apps/web/public/icon.svg`, `public/icons/*`, `docs/design/brand/` |
| `AppShell` option `topBarPhoneOnly` | `packages/ui/src/layout.tsx` |
| Content wrapper: max-width 1280 px, paper background with grain (from the theme) | shell |

Phone tabs: **Staff** Home · Market · Packing · Stock · More. **Owner** Dashboard · Orders · Market · Dues · More. "More" holds every other permitted item, the signed-in user and Logout.

### Role logic (kept)

- Role still comes from `GET /users/me`; only `ADMIN` is Owner. While loading or on error the user is treated as Staff, exactly as before.
- Owner-only items are the same four: Reports, Users & Roles, Activity, Settings. They are hidden from Staff in the sidebar, rail, tabs and More.
- The "Not permitted" pages are unchanged (they live in the pages).
- Logout makes the same `POST /auth/logout`, clears auth and redirects to `/login`.

### Non-styling lines touched (and why)

1. **One `/users/me` call per page load instead of two.** The old Sidebar and Header each called it; the new shell calls it once and shares the result. Same endpoint, same handling.
2. **Active-item match:** it is now exact or a sub-path (`/stock` no longer lights up on `/stock-movements`). The old `startsWith` highlighted both. This only affects the highlight.
3. **Invoices in the desktop sidebar:** the old desktop sidebar omitted it, while the phone menu listed it for every role. The prompt's Ship group includes it. The route and its permissions are unchanged.

## Acceptance

| ID | Check | Result | Evidence |
|---|---|---|---|
| B-E2E | All TASK-01–13 API e2e suites unchanged and passing (17 suites, 136 tests); API unit 222 passed; API + web tsc and lint clean | PASS | regression log below |
| B-SHELL-* | Shell screenshots at 390 / 834 / 1440 for Owner and Staff; Owner sees all 4 Owner items, Staff sees none (checked by visible link targets in sidebar, rail, tabs and More); axe 0 serious/critical; no overflow | PASS (6/6) | `shell-{owner,staff}-{390,834,1440}.png`, `shell-*-390-more.png`, `axe-results.json` |
| B-TABS | Phone tabs by role match the spec exactly | PASS | B-SHELL-*-390 |
| B-PIN-* | Tablet rail pins to the full sidebar and collapses back | PASS | `shell-*-834-pinned.png` |
| B-DIRECT-staff | Staff direct URL `/users`, `/activity` → "Not permitted" | PASS | run log |
| B-NOSCROLL-* | No horizontal scroll at 390 px on all 17 routes, Owner and Staff | PASS | run log |
| B-LOGIN-* | Login split (desktop) / stacked (phone); axe 0; wrong password still shows "Invalid email or password." | PASS | `login-390.png`, `login-1440.png` |
| B-BUILD | `next build` (web) exit 0; contrast script: all 23 pairs pass | PASS | run log |

Regression (each e2e suite on its own fresh DB): TASK01 9 · TASK02 8 · TASK03 19 · TASK04 7 · TASK05 5 · TASK06 7 · TASK07 9 · TASK08 12 · TASK09 7 · TASK10 10 · TASK11 5 · TASK12 9 · TASK13A 12 · TASK13B 3 · TASK13C 6 · TASK13D 5 · TASK13E 3. All passed.

## Findings / mismatches

1. **API rate limits hit by normal-paced browsing in tests.** The global limit is 100 requests/min per IP, login 10/min and refresh 30/min. A fast 17-route sweep exceeds them: blocked requests return 429 before the request logger, so pages looked half-loaded. The verification is now paced. This is the same family as open decision **D51** (staff behind one shop IP share the refresh budget). It is not changed here (UI-only task); D51 needs Parth's call.
2. **Logo source resolution:** the supplied logo is 204 px. The "h" mark traced cleanly. The "Bhini Naturals®" wordmark under it is about 20 px tall and can't be traced faithfully, so the UI pairs the vector mark with the name set in the display font. Original artwork (AI/EPS/SVG/PDF or a PNG of 1000 px or more) would let us use the real wordmark. See `docs/design/brand/README.md`.
3. The pages themselves still use the old colours. That is WP-15C, together with the palette lock.

## Handoff checkpoint

- Next: WP-15C (restyle every route, palette lock, colour-class grep, table→card, sweep) on `task/15c-ops-screens`.
- Pages should not wrap themselves in `Page`; the shell already provides the padded, max-width, `@container` content area. Use `PageHeader` at the top of each page.
- New decisions to record at the end of TASK-15 (D52 onward): error colour = ink; deep shades for text; phone tabs per role; one shared billing UI; logo = traced mark until original artwork is supplied.
