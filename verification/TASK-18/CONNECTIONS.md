# TASK-18 · Connection audit

**264 of 264 connections pass.** Live checks: fresh disposable database `bhini_t17_conn18` seeded like the demo (dropped afterwards), the branch's own builds, 25 Nov 2026.

- 79 of 79 live checks (shop → OPS, browser → bridge, data flows, security)
- 185 of 185 OPS web calls match an existing endpoint (method and path)

## 1. Shop server → OPS API
| Caller | Endpoint | Method | Role used | Tested how | Result |
|---|---|---|---|---|---|
| lib/server/ops.ts obtain | `/auth/login` | POST | public (service account) | live call, status and fields the shop reads | PASS · 200 · shape ok |
| lib/server/ops.ts obtain | `/auth/refresh` | POST | public + refresh token | live call, status and fields the shop reads | PASS · 200 · shape ok |
| catalogue (app.ts) | `/products?active=true&website=true` | GET | Staff (service) | live call, status and fields the shop reads | PASS · 200 · 32 rows · shape ok |
| best before (app.ts) | `/batches` | GET | Staff (service) | live call, status and fields the shop reads | PASS · 200 · 33 rows · shape ok |
| stock badges (checkout.ts availability) | `/orders/availability?productIds=…` | GET | Staff (service) | live call, status and fields the shop reads | PASS · 200 · 32 rows · shape ok |
| market days (app.ts) | `/farmer-market/market-days` | GET | Staff (service) | live call, status and fields the shop reads | PASS · 200 · 4 rows · shape ok |
| customer match (checkout.ts) | `/customers?q=<phone>&pageSize=50` | GET | Staff (service) | live call, status and fields the shop reads | PASS · 200 · 1 rows · shape ok |
| customer create (checkout.ts) | `/customers` | POST | Staff (service) | live call, status and fields the shop reads | PASS · 201 · shape ok |
| customer create, same person twice | `/customers` | POST | Staff (service) | live call, refusal the bridge relies on | PASS · 409 · "A customer with this phone already exists: Synthetic Conn (5346834d-c3" |
| WEBSITE order (checkout.ts) | `/orders` | POST | Staff (service) | live call, status and fields the shop reads | PASS · 201 · shape ok |
| WEBSITE order beyond stock | `/orders` | POST | Staff (service) | live call, refusal the bridge relies on | PASS · 409 · "Not enough stock for Minty Salt Bar 80 g: 0 available" |
| WEBSITE order with a price sent | `/orders` | POST | Staff (service) | live call, OPS itself refuses a client price | PASS · 400 · "items.0.price comes from Product Master" |
| order status (own-order.ts, pay) | `/orders/:id` | GET | Staff (service) | live call, status and fields the shop reads | PASS · 200 · shape ok |
| order price | `/orders/:id` | GET | Staff (service) | price = Product Master | PASS · unit ₹65, master ₹65 |
| payment (checkout.ts recordPayment) | `/payments` | POST | Staff (service) | live call, status and fields the shop reads | PASS · 201 · shape ok |
| payment twice | `/payments` | POST | Staff (service) | live call, second payment refused | PASS · 409 · "Payment already exists for this order" |
| track order (checkout.ts) | `/orders?customerId=:id&source=WEBSITE` | GET | Staff (service) | live call, status and fields the shop reads | PASS · 200 · 1 rows · shape ok |
| staff login (staff.ts) | `/auth/login` | POST | public (salesperson) | live call, status and fields the shop reads | PASS · 200 · shape ok |
| staff role (staff.ts) | `/users/me` | GET | Staff (salesperson) | live call, status and fields the shop reads | PASS · 200 · shape ok |
| staff refresh (staff.ts) | `/auth/refresh` | POST | public + refresh token | live call, status and fields the shop reads | PASS · 200 · shape ok |
| billing market list | `/farmer-market/market-days` | GET | Staff (salesperson) | live call, status and fields the shop reads | PASS · 200 · 4 rows · shape ok |
| billing tiles | `/farmer-market/market-days/:id/stock-lines` | GET | Staff (salesperson) | live call, status and fields the shop reads | PASS · 200 · 12 rows · shape ok |
| billing prices | `/products` | GET | Staff (salesperson) | live call, status and fields the shop reads | PASS · 200 · 32 rows · shape ok |
| walk-in Cash | `/farmer-market/market-days/:id/walk-in` | POST | Staff (salesperson) | live call, status and fields the shop reads | PASS · 201 |
| walk-in UPI | `/farmer-market/market-days/:id/walk-in` | POST | Staff (salesperson) | live call, status and fields the shop reads | PASS · 201 |
| walk-in Card | `/farmer-market/market-days/:id/walk-in` | POST | Staff (salesperson) | live call, status and fields the shop reads | PASS · 201 |
| walk-in Pay later | `/farmer-market/market-days/:id/walk-in` | POST | Staff (salesperson) | live call, status and fields the shop reads | PASS · 201 |
| walk-in beyond the stall | `/farmer-market/market-days/:id/walk-in` | POST | Staff (salesperson) | live call, refusal the bridge relies on | PASS · 400 · "Only 4 left at this market for Lipstick – Nude stick batch LS-2610" |
| staff logout | `/auth/logout` | POST | public + refresh token | live call, status and fields the shop reads | PASS · 204 |
| refresh after logout | `/auth/refresh` | POST | revoked token | live call, session is really gone | PASS · 401 · "Invalid refresh token" |
| no token | `/products` | GET | nobody | live call, refused without a login | PASS · 401 · "Unauthorized" |
| no token | `/orders` | GET | nobody | live call, refused without a login | PASS · 401 · "Unauthorized" |
| no token | `/customers` | GET | nobody | live call, refused without a login | PASS · 401 · "Unauthorized" |
| no token | `/farmer-market/market-days` | GET | nobody | live call, refused without a login | PASS · 401 · "Unauthorized" |
| service account stays limited | `/reports/daily-summary?date=2026-11-25` | GET | Staff (service) | live call, Owner-only for the website account (D66) | PASS · 403 · "Forbidden resource" |
| service account stays limited | `/users` | GET | Staff (service) | live call, Owner-only for the website account (D66) | PASS · 403 · "Forbidden resource" |
| service account stays limited | `/audit-logs` | GET | Staff (service) | live call, Owner-only for the website account (D66) | PASS · 403 · "Forbidden resource" |

## 1b. Browser → the shop's bridge
| Caller | Endpoint | Method | Role used | Tested how | Result |
|---|---|---|---|---|---|
| shop page | `/` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/shop` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/shop?cat=soaps` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/p/hair-oil` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/checkout` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/account` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/staff/login` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/sitemap.xml` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/robots.txt` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/manifest.webmanifest` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/api/bag` | POST | browser → bridge | live call to the running shop | PASS · 200 · ₹235 |
| shop page | `/api/checkout` | POST | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/pay/:id` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/api/pay/:id` | POST | browser → bridge | live call to the running shop | PASS · 200 paid |
| shop page | `/order/:id (own device)` | GET | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/order/:id (other device)` | GET | browser → bridge | live call to the running shop | PASS · 307 → /account |
| shop page | `/api/staff/login` | POST | salesperson | live call to the running shop | PASS · 200 |
| shop page | `/api/staff/market` | GET | salesperson | live call to the running shop | PASS · 200 |
| shop page | `/api/staff/market/:id/lines` | GET | salesperson | live call to the running shop | PASS · 200 |
| shop page | `/api/staff/market/:id/walk-in` | POST | salesperson | live call to the running shop | PASS · 200 |
| shop page | `/api/track` | POST | browser → bridge | live call to the running shop | PASS · 200 |
| shop page | `/api/staff/logout` | POST | salesperson | live call to the running shop | PASS · 200 |

## 3. Data flows, end to end
| Caller | Endpoint | Method | Role used | Tested how | Result |
|---|---|---|---|---|---|
| Shop price = Product Master; the order is WEBSITE in OPS |  |  | customer / staff / owner | end to end on the running stack | PASS · type WEBSITE, ₹265 × 3 = ₹795 |
| Demo payment marks the order PAID in OPS |  |  | customer / staff / owner | end to end on the running stack | PASS · PAID |
| Packing in OPS reduces the batch stock |  |  | customer / staff / owner | end to end on the running stack | PASS · 8 → 5 |
| The shop badge follows the stock |  |  | customer / staff / owner | end to end on the running stack | PASS · available 8 → 5, badge "Only 5 left" |
| Oversell race: one succeeds, the other gets the friendly 409 |  |  | customer / staff / owner | end to end on the running stack | PASS · 200 and 409 · "Someone just bought the last of these. We've updated your bag." |
| After the race nothing is oversold |  |  | customer / staff / owner | end to end on the running stack | PASS · available 0 |
| 3-tap cash sale: the stall line goes down |  |  | customer / staff / owner | end to end on the running stack | PASS · 14 → 13 |
| The sale shows in OPS under the salesperson |  |  | customer / staff / owner | end to end on the running stack | PASS · 1 new walk-in under Priya D; market entries in the work summary 5 → 6 |
| Pay later shows in Dues |  |  | customer / staff / owner | end to end on the running stack | PASS · 200 · due ₹150 |
| Track order: right pair shows the status, a wrong pair shows nothing |  |  | customer / staff / owner | end to end on the running stack | PASS · right 200, wrong phone 404, wrong number 404, same answer, no personal data |

## 4. Security spot-checks
| Caller | Endpoint | Method | Role used | Tested how | Result |
|---|---|---|---|---|---|
| bridge ignores a client-sent price | `/api/checkout` | POST | browser | price 1 and total 1 were sent | PASS · OPS total ₹795 |
| No OPS token in pages or answers while signed in |  |  | browser | live check | PASS · 5 answers scanned |
| Staff cookie is HttpOnly, Secure, SameSite=Lax, sealed |  |  | browser | live check | PASS · bhini_staff=***; Path=/; Expires=Wed, 25 Nov 2026 16:27:37 GMT; Max-Age=43200; Secure; HttpOnly; SameSite=lax |
| Staff login is rate limited |  |  | browser | live check | PASS · 401 401 401 401 401 401 401 401 429 429 429 429 |
| Checkout is rate limited |  |  | browser | live check | PASS · 400 400 400 400 400 400 400 400 400 400 429 429 |
| Track order is rate limited |  |  | browser | live check | PASS · 404 404 404 404 404 404 404 404 404 404 429 429 |
| Other sites cannot post to the bridge |  |  | browser | live check | PASS · 403 |
| After sign-out billing is refused |  |  | browser | live check | PASS · 401 |
| Shop log holds no personal data, tokens or passwords |  |  | browser | 150 characters scanned | PASS · {"phones":0,"names":0,"tokens":false,"passwords":false,"emails":0} |
| OPS API log holds no personal data, tokens or passwords |  |  | browser | 52994 characters scanned | PASS · {"phones":0,"names":0,"tokens":false,"passwords":false,"emails":0} |

The same flows are also permanent tests: shop e2e E07 to E13 (order, price, payment, race, customer, tracking, packing), E15 to E20 (billing), E18, E21 (security), E29 (OPS down).

## 2. OPS web → API
Every `api.get/post/patch` call in `apps/web` was matched against the 146 endpoints in the API's controllers. The role shown is what the endpoint allows; the screens themselves were opened as Owner and as Staff (crawler, sweep).

| Endpoint | Method | Called from (line) | Tested how | Result |
|---|---|---|---|---|
| `/audit-logs` | GET | app/activity/page.tsx:34, app/orders/page.tsx:257, app/page.tsx:98 +1 | method and path match a controller | PASS |
| `/auth/login` | POST | app/login/page.tsx:24 | method and path match a controller | PASS |
| `/auth/logout` | POST | components/layout/AppShell.tsx:80 | method and path match a controller | PASS |
| `/auth/refresh` | POST | lib/api.ts | method and path match a controller | PASS |
| `/batches` | GET | app/batches/page.tsx:91, app/page.tsx:88, app/stock/page.tsx:73 +1 | method and path match a controller | PASS |
| `/batches` | POST | app/batches/page.tsx:145 | method and path match a controller | PASS |
| `/batches/:id/card` | GET | app/batches/batch-card.tsx:27 | method and path match a controller | PASS |
| `/batches/:id/production` | GET | app/batches/lot-production.tsx:43 | method and path match a controller | PASS |
| `/batches/:id/production` | POST | app/batches/lot-production.tsx:63 | method and path match a controller | PASS |
| `/batches/:id/production/:productionId/pack` | POST | app/batches/lot-production.tsx:84 | method and path match a controller | PASS |
| `/bulk-batches` | GET | app/batches/page.tsx:90 | method and path match a controller | PASS |
| `/bulk-batches` | POST | app/batches/page.tsx:119 | method and path match a controller | PASS |
| `/bulk-batches/:id` | GET | app/batches/bulk/[id]/page.tsx:104 | method and path match a controller | PASS |
| `/bulk-batches/:id/pack` | POST | app/batches/bulk/[id]/page.tsx:164 | method and path match a controller | PASS |
| `/bulk-batches/:id/wastage` | POST | app/batches/bulk/[id]/page.tsx:185 | method and path match a controller | PASS |
| `/customers` | GET | app/customers/page.tsx:83, app/orders/page.tsx:183 | method and path match a controller | PASS |
| `/customers` | POST | app/customers/page.tsx:111 | method and path match a controller | PASS |
| `/customers/:id` | PATCH | app/customers/[id]/page.tsx:190 | method and path match a controller | PASS |
| `/customers/:id/merge` | POST | app/customers/[id]/page.tsx:215 | method and path match a controller | PASS |
| `/customers/:id/possible-duplicates` | GET | app/customers/[id]/page.tsx:151 | method and path match a controller | PASS |
| `/customers/:id/profile` | GET | app/customers/[id]/page.tsx:150 | method and path match a controller | PASS |
| `/dispatches` | GET | app/dispatch/page.tsx:122, app/page.tsx:88 | method and path match a controller | PASS |
| `/dispatches` | POST | app/dispatch/page.tsx:176 | method and path match a controller | PASS |
| `/dispatches/:id` | GET | app/dispatch/page.tsx:195 | method and path match a controller | PASS |
| `/dispatches/:id/status` | PATCH | app/dispatch/page.tsx:224 | method and path match a controller | PASS |
| `/farmer-market/market-days` | GET | app/market-events/page.tsx:127, app/page.tsx:88, app/payments/dues-panel.tsx:76 +2 | method and path match a controller | PASS |
| `/farmer-market/market-days` | POST | app/market-events/page.tsx:169 | method and path match a controller | PASS |
| `/farmer-market/market-days/:id` | GET | app/market-events/page.tsx:196 | method and path match a controller | PASS |
| `/farmer-market/market-days/:id` | PATCH | app/market-events/page.tsx:269 | method and path match a controller | PASS |
| `/farmer-market/market-days/:id/product-totals` | GET | app/market-events/product-totals.tsx:40, app/page.tsx:114 | method and path match a controller | PASS |
| `/farmer-market/market-days/:id/status` | PATCH | app/market-events/page.tsx:233 | method and path match a controller | PASS |
| `/farmer-market/market-days/:id/stock-lines` | GET | app/market-events/market-lines.ts:22, app/page.tsx:112 | method and path match a controller | PASS |
| `/farmer-market/market-days/:id/walk-in` | POST | app/market-events/ops-billing.ts:42 | method and path match a controller | PASS |
| `/farmer-market/market-days/:marketDayId/market-stocks` | GET | app/market-events/page.tsx:198 | method and path match a controller | PASS |
| `/farmer-market/market-days/:marketDayId/orders` | GET | app/market-events/page.tsx:197 | method and path match a controller | PASS |
| `/inventory/opening-stock/import` | POST | app/stock/import/page.tsx:80 | method and path match a controller | PASS |
| `/inventory/opening-stock/template` | GET | app/stock/import/page.tsx:55 | method and path match a controller | PASS |
| `/inventory/stock-movements` | GET | app/stock-movements/page.tsx:128 | method and path match a controller | PASS |
| `/inventory/stock-movements` | POST | app/stock-movements/page.tsx:223 | method and path match a controller | PASS |
| `/invoices` | GET | app/invoices/page.tsx:126 | method and path match a controller | PASS |
| `/invoices` | POST | app/invoices/page.tsx:163 | method and path match a controller | PASS |
| `/invoices/:id` | GET | app/invoices/page.tsx:186 | method and path match a controller | PASS |
| `/invoices/:id/pdf` | GET | app/invoices/page.tsx:204 | method and path match a controller | PASS |
| `/orders` | GET | app/dispatch/page.tsx:123, app/invoices/page.tsx:127, app/orders/page.tsx:180 +2 | method and path match a controller | PASS |
| `/orders` | POST | app/orders/page.tsx:426 | method and path match a controller | PASS |
| `/orders/:id` | GET | app/orders/page.tsx:237 | method and path match a controller | PASS |
| `/orders/:id/status` | PATCH | app/orders/page.tsx:296 | method and path match a controller | PASS |
| `/orders/availability` | GET | app/orders/page.tsx:350 | method and path match a controller | PASS |
| `/packagings` | GET | app/packaging/page.tsx:122 | method and path match a controller | PASS |
| `/packagings` | POST | app/packaging/page.tsx:162 | method and path match a controller | PASS |
| `/packagings/:id` | GET | app/packaging/page.tsx:187 | method and path match a controller | PASS |
| `/packagings/:id/batch-options` | GET | app/packaging/pack-panel.tsx:56 | method and path match a controller | PASS |
| `/packagings/:id/status` | PATCH | app/packaging/pack-panel.tsx:88 | method and path match a controller | PASS |
| `/payments` | POST | app/payments/dues-panel.tsx:102, app/payments/page.tsx:223 | method and path match a controller | PASS |
| `/payments` | GET | app/payments/page.tsx:127 | method and path match a controller | PASS |
| `/payments/:id` | PATCH | app/payments/dues-panel.tsx:100, app/payments/page.tsx:213 | method and path match a controller | PASS |
| `/payments/:id` | GET | app/payments/page.tsx:252 | method and path match a controller | PASS |
| `/payments/:id/history` | GET | app/payments/dues-panel.tsx:126 | method and path match a controller | PASS |
| `/payments/dues` | GET | app/page.tsx:97, app/page.tsx:113, app/payments/dues-panel.tsx:61 | method and path match a controller | PASS |
| `/payments/dues/export/csv` | GET | app/payments/dues-panel.tsx:146, app/reports/page.tsx | method and path match a controller | PASS |
| `/products` | GET | app/batches/bulk/[id]/page.tsx:105, app/batches/page.tsx:92, app/market-events/ops-billing.ts:23 +4 | method and path match a controller | PASS |
| `/products` | POST | app/products/page.tsx:170 | method and path match a controller | PASS |
| `/products/:id` | PATCH | app/products/page.tsx:167 | method and path match a controller | PASS |
| `/raw-material-references` | GET | app/batches/raw-materials.tsx:30 | method and path match a controller | PASS |
| `/raw-material-references` | POST | app/batches/raw-materials.tsx:53 | method and path match a controller | PASS |
| `/raw-material-references/materials` | GET | app/batches/raw-materials.tsx:31 | method and path match a controller | PASS |
| `/reports/customer-history` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/daily-summary` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/employee-activity` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/customer-history/csv` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/daily-summary/csv` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/day-close/:marketDayId/csv` | GET | app/market-events/day-close-panel.tsx:49, app/page.tsx | method and path match a controller | PASS |
| `/reports/export/dispatch/csv` | GET | app/dispatch/page.tsx | method and path match a controller | PASS |
| `/reports/export/employee-activity/csv` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/incentive-summary/csv` | GET | app/activity/summary/page.tsx:69, app/page.tsx | method and path match a controller | PASS |
| `/reports/export/inventory-movements/csv` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/inventory-movements/excel` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/invoices/csv` | GET | app/reports/page.tsx, app/invoices/page.tsx | method and path match a controller | PASS |
| `/reports/export/market-day/:marketDayId/csv` | GET | app/reports/page.tsx:446, app/reports/page.tsx, app/page.tsx | method and path match a controller | PASS |
| `/reports/export/market-day/:marketDayId/product-totals/csv` | GET | app/market-events/product-totals.tsx:52 | method and path match a controller | PASS |
| `/reports/export/orders-all-sources/csv` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/orders/csv` | GET | app/orders/page.tsx:267, app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/orders/excel` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/payments/csv` | GET | app/reports/page.tsx, app/page.tsx | method and path match a controller | PASS |
| `/reports/export/payments/excel` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/products/csv` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/products/excel` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/sales-by-product/csv` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/sales/csv` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/sales/excel` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/special-stock-movements/csv` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/stock-attention/csv` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/export/stock/csv` | GET | app/reports/page.tsx, app/page.tsx | method and path match a controller | PASS |
| `/reports/export/stock/excel` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/incentive-summary` | GET | app/activity/summary/page.tsx:59, app/page.tsx:99, app/page.tsx:100 | method and path match a controller | PASS |
| `/reports/inventory-movements` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/invoices` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/orders` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/payments` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/pending-payments` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/print/daily-summary` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/print/day-close/:marketDayId` | GET | app/reports/page.tsx, app/market-events/print-buttons.tsx | method and path match a controller | PASS |
| `/reports/print/market-day/:marketDayId` | GET | app/reports/page.tsx, app/market-events/print-buttons.tsx | method and path match a controller | PASS |
| `/reports/print/packing/:marketDayId` | GET | app/reports/page.tsx, app/market-events/print-buttons.tsx | method and path match a controller | PASS |
| `/reports/products` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/sales` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/sales-by-product` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/special-stock-movements` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/stock` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/stock-attention` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/reports/website-orders` | GET | app/reports/page.tsx | method and path match a controller | PASS |
| `/sales/:id/payment` | PATCH | app/payments/dues-panel.tsx:98 | method and path match a controller | PASS |
| `/sales/:id/payment-history` | GET | app/payments/dues-panel.tsx:118 | method and path match a controller | PASS |
| `/sales/pending-payments` | GET | app/payments/pending-by-market.tsx:46 | method and path match a controller | PASS |
| `/settings` | GET | app/settings/page.tsx:69, app/stock/page.tsx:75 | method and path match a controller | PASS |
| `/settings` | PATCH | app/settings/page.tsx:87 | method and path match a controller | PASS |
| `/users` | GET | app/activity/page.tsx:42, app/users/page.tsx:29 | method and path match a controller | PASS |
| `/users` | POST | app/users/page.tsx:58 | method and path match a controller | PASS |
| `/users/:id` | PATCH | app/users/page.tsx:72, app/users/page.tsx:86 | method and path match a controller | PASS |
| `/users/:id/reset-password` | POST | app/users/page.tsx:101 | method and path match a controller | PASS |
| `/users/me` | GET | app/%5Fui/page.tsx:85, app/activity/page.tsx:29, app/activity/summary/page.tsx:54 +15 | method and path match a controller | PASS |

Not called by OPS web (25): some are used by the shop or by tests, some are kept from earlier versions. **Four have no caller on any screen although the BRD needs them: market-stocks, market-movements, orders and order-items under /farmer-market (POST) (see BRD_AUDIT.md).** Also without a screen, not required by the BRD: editing a batch or a bulk batch, POST /sales. `GET /`, `PATCH /bulk-batches/:id`, `GET /batches/stock-summary`, `GET /batches/:id/stock-summary`, `GET /batches/:id`, `PATCH /batches/:id`, `GET /customers/search`, `GET /customers/:id/history`, `GET /customers/:id`, `POST /farmer-market/orders`, `POST /farmer-market/order-items`, `GET /farmer-market/orders/:id`, `POST /farmer-market/market-stocks`, `POST /farmer-market/market-movements`, `GET /health`, `GET /inventory/batches/:batchId/stock-movements`, `GET /inventory/stock-movements/:id`, `GET /products/:id`, `GET /reports/farmer-market`, `POST /sales`, `GET /sales`, `GET /sales/payment-report`, `GET /sales/payment-report/export`, `GET /sales/:id`, `GET /users/:id`

## 5. Configuration
| Check | Result | Evidence |
|---|---|---|
| Every variable the shop reads is set for the demo | PASS | `scripts/demo/lib.mjs` sets all 9 `SHOP_*` variables; names and `NODE_ENV` match `process.env` use in `apps/shop` |
| … and listed in the example files | PASS after fix `79fb063` | `SHOP_DEMO` was missing from `apps/shop/.env.example`; `NEXT_PUBLIC_UI_GALLERY` from `apps/web/.env.example` |
| … and in RUNBOOK | PASS | §2 (API, web), §14 (shop, including `SHOP_DEMO` and its "never in production" rule) |
| API variables for the demo | PASS | `DATABASE_URL` is always replaced with `bhini_demo`, `CORS_ORIGINS` = the OPS address, `TRUST_PROXY=loopback`; the JWT secrets come from the untracked `apps/api/.env` |
| OPS web | PASS | `NEXT_PUBLIC_API_URL=http://localhost:4000` |
| Ports | PASS | API 4000, OPS 5000, shop 5100 |
| Nothing in the demo points at `bhini_naturals` | PASS | PostgreSQL shows connections to `bhini_demo` only; the demo tool refuses any other name and refuses `BHINI_ALLOW_LIVE_DB`. Live counters 3688 / 466 / 11, unchanged since TASK-17 |
| Note | | `apps/api/.env` itself names the live database (it always has). Start the API only with the demo script for a demo, as DEMO.md says |
