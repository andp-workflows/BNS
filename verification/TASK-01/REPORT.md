# TASK-01 Verification Report

| ID | Status | Evidence |
| --- | --- | --- |
| M1 | PASS | migration-log.txt — prisma migrate deploy exit 0, 16 migrations applied on fresh bhini_task01_verify (public schema) |
| M2 | PASS | migration-log.txt — prisma migrate status: "Database schema is up to date!", exit 0 |
| U1 | PASS | 01-login-page.png — /login loaded with "Sign in" form; setup-log.txt — bootstrap:owner run 1 exit 0, run 2 exit 1 "An Owner already exists" |
| U2 | PASS | 02-owner-dashboard.png — login ok, url /, sidebar "Users & Roles" link present |
| U3 | PASS | 03-users-list.png — row: Verify Owner owner.verify@bhini.test Owner Active 11/15/2026, 4:31:07 PM EditDeactivateReset password |
| U4 | PASS | 04-create-staff-form.png — form filled for staff.one@bhini.test, password input type="password" (masked) |
| U5 | PASS | 05-staff-created.png — staff.one row: "Staff One staff.one@bhini.test Staff Active Never EditDeactivateReset password"; staff.two row: "Staff Two staff.two@bhini.test Staff Active Never EditDeactivateReset password" |
| U6 | PASS | 06-edit-staff.png — list shows "Staff One Edited" for staff.one@bhini.test |
| U7 | PASS | 07-owner-self-protect.png — own-row Deactivate disabled=true, role select disabled=true; A0 (api-log.md): PATCH own role→EMPLOYEE 409, isActive:false 409 |
| U8 | PASS | 08-deactivate-staff-two.png — staff.two row shows "Inactive" |
| U9 | PASS | 09-logout.png — after Logout url /login |
| U10 | PASS | 10-back-after-logout.png — after goBack url /login; app shell visible=false, Users page visible=false |
| U11 | PASS | 11-staff-dashboard.png — login as STAFF.ONE@BHINI.TEST ok, url /, sidebar Users links=0 |
| U12 | PASS | 12-staff-users-blocked.png — /users as staff.one shows "Not permitted"=true |
| U13 | PASS | 13-staff-two-login-blocked.png — outcome error; "Invalid email or password." shown, url /login |
| U14 | PASS | 14-reset-password.png — reset-password 201; old password: UI error, API 401; new password UI login ok |
| U15 | PASS | 15a-two-devices.png, 15b-two-devices.png — context A ok (still on dashboard after reload), context B ok |
| A1 | PASS | api-log.md — staff.one: GET /users 403, GET /users/:id 403, POST /users 403, PATCH self role 403, reset-password 403 |
| A2 | PASS | api-log.md — GET /users/me 200; password/tokenHash/hashedRefreshToken absent=true |
| A3 | PASS | api-log.md — GET /users 200, 3 users; secrets absent=true |
| A4 | PASS | api-log.md — refresh A 200, reuse A 401, refresh B 200 |
| A5 | PASS | api-log.md — refresh C 200; after 35s reuse C 401, refresh D 401 |
| A6 | PASS | api-log.md — concurrent refresh statuses 200/401; refresh with winner's token 200 |
| A7 | PASS | api-log.md — logout 204, refresh F afterwards 401 |
| A8 | PASS | api-log.md — before deactivation login 200/products 200; after: /products 401, refresh 401, login 401 |
| A9 | PASS | api-log.md — owner /products 200, owner /orders 200, owner /batches 200, staff.one /products 200, staff.one /orders 200, staff.one /batches 200 |
| A10 | PASS | api-log.md — POST /users with "Staff.One@BHINI.test" → 409 "User with this email already exists" |
| Security e2e suite | PASS | test-summary.txt — auth.e2e.spec.ts on bhini_task01_e2e: 9/9 tests passed, exit 0 |
| API unit tests | PASS | test-summary.txt — 13 suites passed (1 e2e suite skipped when TASK01_E2E unset), 120 tests passed, 0 failed |
| API build | PASS | test-summary.txt — nest build exit 0, apps/api/dist/main.js exists |
| Web build | PASS | test-summary.txt — next build exit 0, all routes generated incl. /login and /users |

Totals: 31 PASS, 0 FAIL, 0 BLOCKED
