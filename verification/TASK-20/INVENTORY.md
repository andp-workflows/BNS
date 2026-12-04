# TASK-20 · Inventory (TASK-19 code, demo stack, 29 Nov 2026)

Method: `bhini_demo` freshly reset at the `task/19-ui-ux` code (`92a08ae`), production builds. A crawler (Playwright, Chrome) opened every route of OPS as Owner and as Staff and every route of the website as a customer and as a signed-in salesperson, at 1440 and 390 px, took a screenshot of each, read the console, then clicked one of every distinct button and checked every internal link. Results: `screens/` (JPEG), `crawl/result.json`.

**Totals: 186 page views, 840 clicks, 81 links checked, 0 findings** (no 404 or 500, no console error other than the known K1 401 on a full OPS reload, no button that does nothing, no `undefined`, `NaN`, empty price or "₹ ₹", no sideways scroll at 390).

## 1. Screens

Status counts (unique routes, both roles counted once):

| App | Built + working | Built, partly working | Placeholder or stub | Missing (backend exists) | Missing (no backend) |
|---|---|---|---|---|---|
| OPS (22 routes incl. `/reports?report=daily-summary`) | 21 | 1 (Farmers Market: D83, D84) | 0 (`/_ui` gallery is hidden in production, by design) | 4 (batch edit, bulk batch edit, pre-order import, customer history import) | 3 (product import, reviews, subscribers) |
| Website (37 routes incl. 13 product pages and 9 filtered shop views) | 37, of which 9 show placeholder content (About, Contact details, 6 policy pages, Testimonials) | 0 | 0 | 0 | 3 (reviews panel, contact button, subscribe) |

"Placeholder content" = the page works; its words wait for Amrita (`[From Bhini: …]`, 17 distinct placeholders listed in §4).

### Missing screens
| Missing | Backend | Note |
|---|---|---|
| Edit a batch (number, expiry, planned qty, owner) | `PATCH /batches/:id` exists | Batches page only creates; mistakes need the API |
| Edit a bulk batch (Owner) | `PATCH /bulk-batches/:id` exists, tested (T03 E11) | |
| Import pre-orders (the Google Form export) | parser exists, server command only (`import:history --source preorders`) | entry works on screen (TASK-19) |
| Import customer history (receipt book) | server command only | one-time go-live load |
| Product import | none | needed for C6 prices (C5) |
| Reviews, Subscribers (Owner) | none | C2, C3 |

## 1a. Every route and role

### OPS (44 route × role rows)
| Role | Route | Purpose | Status | Console errors (K1 401s) | Screenshots (1440, 390) |
|---|---|---|---|---|---|
| owner | `/login` | Sign in | Built + working | 0 (0) | `screens/owner-1440-login.jpg` `screens/owner-390-login.jpg` |
| staff | `/login` | Sign in | Built + working | 0 (0) | `screens/staff-1440-login.jpg` `screens/staff-390-login.jpg` |
| owner | `/` | Dashboard (Owner: dues, stock, dispatch, markets, activity, exports; Staff: to-do, market, stock, no ₹) | Built + working | 0 (4) | `screens/owner-1440-home.jpg` `screens/owner-390-home.jpg` |
| staff | `/` | Dashboard (Owner: dues, stock, dispatch, markets, activity, exports; Staff: to-do, market, stock, no ₹) | Built + working | 0 (4) | `screens/staff-1440-home.jpg` `screens/staff-390-home.jpg` |
| staff | `/orders` | Create and list orders; status; export CSV | Built + working | 0 (10) | `screens/staff-1440-orders.jpg` `screens/staff-390-orders.jpg` |
| owner | `/orders` | Create and list orders; status; export CSV | Built + working | 0 (10) | `screens/owner-1440-orders.jpg` `screens/owner-390-orders.jpg` |
| staff | `/customers` | Customers list, search, add | Built + working | 0 (4) | `screens/staff-1440-customers.jpg` `screens/staff-390-customers.jpg` |
| owner | `/customers` | Customers list, search, add | Built + working | 0 (4) | `screens/owner-1440-customers.jpg` `screens/owner-390-customers.jpg` |
| staff | `/customers/:id` | Customer profile: orders, dues, gifts, notes, merge (Owner) | Built + working | 0 (8) | `screens/staff-1440-customers_id.jpg` `screens/staff-390-customers_id.jpg` |
| owner | `/customers/:id` | Customer profile: orders, dues, gifts, notes, merge (Owner) | Built + working | 0 (8) | `screens/owner-1440-customers_id.jpg` `screens/owner-390-customers_id.jpg` |
| staff | `/market-events` | Farmers Market: days, state guide, send stock, pre-orders, gift/sample/damage/return, billing, prints, preparation totals, day-close | Built, partly working: customer can't be linked to a market gift (D83); pre-orders can't be edited or cancelled (D84) | 0 (4) | `screens/staff-1440-market_events.jpg` `screens/staff-390-market_events.jpg` |
| owner | `/market-events` | Farmers Market: days, state guide, send stock, pre-orders, gift/sample/damage/return, billing, prints, preparation totals, day-close | Built, partly working: customer can't be linked to a market gift (D83); pre-orders can't be edited or cancelled (D84) | 0 (4) | `screens/owner-1440-market_events.jpg` `screens/owner-390-market_events.jpg` |
| staff | `/payments` | Payments and dues, collect, export | Built + working | 0 (10) | `screens/staff-1440-payments.jpg` `screens/staff-390-payments.jpg` |
| owner | `/payments` | Payments and dues, collect, export | Built + working | 0 (10) | `screens/owner-1440-payments.jpg` `screens/owner-390-payments.jpg` |
| staff | `/products` | Product Master (Owner edits) | Built + working | 0 (2) | `screens/staff-1440-products.jpg` `screens/staff-390-products.jpg` |
| owner | `/products` | Product Master (Owner edits) | Built + working | 0 (2) | `screens/owner-1440-products.jpg` `screens/owner-390-products.jpg` |
| owner | `/batches` | Batches and bulk batches, production and packing | Built + working | 0 (10) | `screens/owner-1440-batches.jpg` `screens/owner-390-batches.jpg` |
| staff | `/batches` | Batches and bulk batches, production and packing | Built + working | 0 (10) | `screens/staff-1440-batches.jpg` `screens/staff-390-batches.jpg` |
| owner | `/batches/bulk/:id` | Bulk batch: pack, wastage | Built + working | 0 (8) | `screens/owner-1440-batches_bulk_id.jpg` `screens/owner-390-batches_bulk_id.jpg` |
| staff | `/batches/bulk/:id` | Bulk batch: pack, wastage | Built + working | 0 (8) | `screens/staff-1440-batches_bulk_id.jpg` `screens/staff-390-batches_bulk_id.jpg` |
| staff | `/stock` | Stock by product, batch, expiry; low and expiring | Built + working | 0 (10) | `screens/staff-1440-stock.jpg` `screens/staff-390-stock.jpg` |
| owner | `/stock` | Stock by product, batch, expiry; low and expiring | Built + working | 0 (10) | `screens/owner-1440-stock.jpg` `screens/owner-390-stock.jpg` |
| staff | `/stock-movements` | Damage, gift, sample, return, stock IN (Owner) | Built + working | 0 (10) | `screens/staff-1440-stock_movements.jpg` `screens/staff-390-stock_movements.jpg` |
| owner | `/stock-movements` | Damage, gift, sample, return, stock IN (Owner) | Built + working | 0 (10) | `screens/owner-1440-stock_movements.jpg` `screens/owner-390-stock_movements.jpg` |
| staff | `/stock/import` | Opening stock import (Owner, CSV) | Built + working: "Owner only" for Staff, as designed | 0 (4) | `screens/staff-1440-stock_import.jpg` `screens/staff-390-stock_import.jpg` |
| owner | `/stock/import` | Opening stock import (Owner, CSV) | Built + working (CSV only; see §3) | 0 (4) | `screens/owner-1440-stock_import.jpg` `screens/owner-390-stock_import.jpg` |
| staff | `/packaging` | Packing orders by batch | Built + working | 0 (6) | `screens/staff-1440-packaging.jpg` `screens/staff-390-packaging.jpg` |
| owner | `/packaging` | Packing orders by batch | Built + working | 0 (6) | `screens/owner-1440-packaging.jpg` `screens/owner-390-packaging.jpg` |
| staff | `/dispatch` | Dispatch status and notes; export | Built + working | 0 (8) | `screens/staff-1440-dispatch.jpg` `screens/staff-390-dispatch.jpg` |
| owner | `/dispatch` | Dispatch status and notes; export | Built + working | 0 (8) | `screens/owner-1440-dispatch.jpg` `screens/owner-390-dispatch.jpg` |
| staff | `/invoices` | Invoices, PDF, export | Built + working | 0 (8) | `screens/staff-1440-invoices.jpg` `screens/staff-390-invoices.jpg` |
| owner | `/invoices` | Invoices, PDF, export | Built + working | 0 (8) | `screens/owner-1440-invoices.jpg` `screens/owner-390-invoices.jpg` |
| staff | `/reports` | 16 reports, CSV/XLSX, prints (Owner) | Built + working: "Owner only" / "Not permitted", as designed | 0 (4) | `screens/staff-1440-reports.jpg` `screens/staff-390-reports.jpg` |
| owner | `/reports` | 16 reports, CSV/XLSX, prints (Owner) | Built + working | 0 (4) | `screens/owner-1440-reports.jpg` `screens/owner-390-reports.jpg` |
| staff | `/activity` | Activity log (Owner) | Built + working: "Owner only" / "Not permitted", as designed | 0 (4) | `screens/staff-1440-activity.jpg` `screens/staff-390-activity.jpg` |
| owner | `/activity` | Activity log (Owner) | Built + working | 0 (4) | `screens/owner-1440-activity.jpg` `screens/owner-390-activity.jpg` |
| staff | `/activity/summary` | Work summary by employee, product, batch (Owner) | Built + working: "Owner only" / "Not permitted", as designed | 0 (4) | `screens/staff-1440-activity_summary.jpg` `screens/staff-390-activity_summary.jpg` |
| owner | `/activity/summary` | Work summary by employee, product, batch (Owner) | Built + working | 0 (4) | `screens/owner-1440-activity_summary.jpg` `screens/owner-390-activity_summary.jpg` |
| staff | `/users` | Users and roles (Owner) | Built + working: "Owner only" / "Not permitted", as designed | 0 (4) | `screens/staff-1440-users.jpg` `screens/staff-390-users.jpg` |
| owner | `/users` | Users and roles (Owner) | Built + working | 0 (4) | `screens/owner-1440-users.jpg` `screens/owner-390-users.jpg` |
| staff | `/settings` | Business details, low-stock level, lists (Owner) | Built + working: "Owner only" / "Not permitted", as designed | 0 (6) | `screens/staff-1440-settings.jpg` `screens/staff-390-settings.jpg` |
| owner | `/settings` | Business details, low-stock level, lists (Owner) | Built + working | 0 (6) | `screens/owner-1440-settings.jpg` `screens/owner-390-settings.jpg` |
| staff | `/reports?report=daily-summary` | Daily business summary (Owner) | Built + working: "Owner only" / "Not permitted", as designed | 0 (4) | `screens/staff-1440-reports_report_daily_summary.jpg` `screens/staff-390-reports_report_daily_summary.jpg` |
| owner | `/reports?report=daily-summary` | Daily business summary (Owner) | Built + working | 0 (4) | `screens/owner-1440-reports_report_daily_summary.jpg` `screens/owner-390-reports_report_daily_summary.jpg` |

### Website (45 route × role rows)
| Role | Route | Purpose | Status | Console errors (K1 401s) | Screenshots (1440, 390) |
|---|---|---|---|---|---|
| customer | `/` | Dashboard (Owner: dues, stock, dispatch, markets, activity, exports; Staff: to-do, market, stock, no ₹) | Built + working | 0 (0) | `screens/customer-1440-home.jpg` `screens/customer-390-home.jpg` |
| customer | `/shop` | All products, filters, sort, search | Built + working | 0 (0) | `screens/customer-1440-shop.jpg` `screens/customer-390-shop.jpg` |
| customer | `/shop?cat=soaps` | Shop, filtered | Built + working | 0 (0) | `screens/customer-1440-shop_cat_soaps.jpg` `screens/customer-390-shop_cat_soaps.jpg` |
| customer | `/shop?cat=lips` | Shop, filtered | Built + working | 0 (0) | `screens/customer-1440-shop_cat_lips.jpg` `screens/customer-390-shop_cat_lips.jpg` |
| customer | `/shop?cat=face-body` | Shop, filtered | Built + working | 0 (0) | `screens/customer-1440-shop_cat_face_body.jpg` `screens/customer-390-shop_cat_face_body.jpg` |
| customer | `/shop?cat=hair-dye` | Shop, filtered | Built + working | 0 (0) | `screens/customer-1440-shop_cat_hair_dye.jpg` `screens/customer-390-shop_cat_hair_dye.jpg` |
| customer | `/shop?cat=hair-care` | Shop, filtered | Built + working | 0 (0) | `screens/customer-1440-shop_cat_hair_care.jpg` `screens/customer-390-shop_cat_hair_care.jpg` |
| customer | `/shop?cat=bamboo` | Shop, filtered | Built + working | 0 (0) | `screens/customer-1440-shop_cat_bamboo.jpg` `screens/customer-390-shop_cat_bamboo.jpg` |
| customer | `/shop?q=henna` | Shop, filtered | Built + working | 0 (0) | `screens/customer-1440-shop_q_henna.jpg` `screens/customer-390-shop_q_henna.jpg` |
| customer | `/shop?q=zzzz` | Shop, filtered | Built + working | 0 (0) | `screens/customer-1440-shop_q_zzzz.jpg` `screens/customer-390-shop_q_zzzz.jpg` |
| customer | `/shop?wish=1` | Shop, filtered | Built + working | 0 (0) | `screens/customer-1440-shop_wish_1.jpg` `screens/customer-390-shop_wish_1.jpg` |
| customer | `/shop?stock=1&sort=low` | Shop, filtered | Built + working | 0 (0) | `screens/customer-1440-shop_stock_1_sort_low.jpg` `screens/customer-390-shop_stock_1_sort_low.jpg` |
| customer | `/p/charcoal` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_charcoal.jpg` `screens/customer-390-p_charcoal.jpg` |
| customer | `/p/coconut-delight` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_coconut_delight.jpg` `screens/customer-390-p_coconut_delight.jpg` |
| customer | `/p/haldi-chandan` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_haldi_chandan.jpg` `screens/customer-390-p_haldi_chandan.jpg` |
| customer | `/p/minty-salt-bar` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_minty_salt_bar.jpg` `screens/customer-390-p_minty_salt_bar.jpg` |
| customer | `/p/neem-oatmilk` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_neem_oatmilk.jpg` `screens/customer-390-p_neem_oatmilk.jpg` |
| customer | `/p/papaya-ricemilk` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_papaya_ricemilk.jpg` `screens/customer-390-p_papaya_ricemilk.jpg` |
| customer | `/p/lip-balm-guava` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_lip_balm_guava.jpg` `screens/customer-390-p_lip_balm_guava.jpg` |
| customer | `/p/lip-balm-rose` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_lip_balm_rose.jpg` `screens/customer-390-p_lip_balm_rose.jpg` |
| customer | `/p/lipstick-nude` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_lipstick_nude.jpg` `screens/customer-390-p_lipstick_nude.jpg` |
| customer | `/p/lipstick-rosewood` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_lipstick_rosewood.jpg` `screens/customer-390-p_lipstick_rosewood.jpg` |
| customer | `/p/face-body-lotion` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_face_body_lotion.jpg` `screens/customer-390-p_face_body_lotion.jpg` |
| customer | `/p/rose-water` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_rose_water.jpg` `screens/customer-390-p_rose_water.jpg` |
| customer | `/p/henna-with-herbs` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_henna_with_herbs.jpg` `screens/customer-390-p_henna_with_herbs.jpg` |
| customer | `/p/indigo` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_indigo.jpg` `screens/customer-390-p_indigo.jpg` |
| customer | `/p/conditioner-bar` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_conditioner_bar.jpg` `screens/customer-390-p_conditioner_bar.jpg` |
| customer | `/p/hair-oil` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_hair_oil.jpg` `screens/customer-390-p_hair_oil.jpg` |
| customer | `/p/hair-pack-powder` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_hair_pack_powder.jpg` `screens/customer-390-p_hair_pack_powder.jpg` |
| customer | `/p/bamboo-toothbrush` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_bamboo_toothbrush.jpg` `screens/customer-390-p_bamboo_toothbrush.jpg` |
| customer | `/p/kids-bamboo-toothbrush` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_kids_bamboo_toothbrush.jpg` `screens/customer-390-p_kids_bamboo_toothbrush.jpg` |
| customer | `/p/natural-loofah` | Product page | Built + working | 0 (0) | `screens/customer-1440-p_natural_loofah.jpg` `screens/customer-390-p_natural_loofah.jpg` |
| customer | `/checkout` | Bag and checkout | Built + working | 0 (0) | `screens/customer-1440-checkout.jpg` `screens/customer-390-checkout.jpg` |
| customer | `/account` | Track my order; staff sign in | Built + working | 0 (0) | `screens/customer-1440-account.jpg` `screens/customer-390-account.jpg` |
| customer | `/staff/login` | Salesperson sign in → billing | Built + working | 0 (0) | `screens/customer-1440-staff_login.jpg` `screens/customer-390-staff_login.jpg` |
| customer | `/about` | About Us (placeholder text) | Built + working; content is a placeholder (D80) | 0 (0) | `screens/customer-1440-about.jpg` `screens/customer-390-about.jpg` |
| customer | `/contact` | Contact details, WhatsApp, map, market days | Built + working; details are placeholders (D80) | 0 (0) | `screens/customer-1440-contact.jpg` `screens/customer-390-contact.jpg` |
| customer | `/policies/shipping` | Shipping & Returns (placeholder text) | Built + working; content is a placeholder (D80) | 0 (0) | `screens/customer-1440-policies_shipping.jpg` `screens/customer-390-policies_shipping.jpg` |
| customer | `/policies/privacy` | Privacy Policy (placeholder) | Built + working; content is a placeholder (D80) | 0 (0) | `screens/customer-1440-policies_privacy.jpg` `screens/customer-390-policies_privacy.jpg` |
| customer | `/policies/terms` | Terms & Conditions (placeholder) | Built + working; content is a placeholder (D80) | 0 (0) | `screens/customer-1440-policies_terms.jpg` `screens/customer-390-policies_terms.jpg` |
| customer | `/policies/refund` | Refund Policy (placeholder) | Built + working; content is a placeholder (D80) | 0 (0) | `screens/customer-1440-policies_refund.jpg` `screens/customer-390-policies_refund.jpg` |
| customer | `/policies/faqs` | FAQs accordion | Built + working; content is a placeholder (D80) | 0 (0) | `screens/customer-1440-policies_faqs.jpg` `screens/customer-390-policies_faqs.jpg` |
| customer | `/policies/testimonials` | Testimonials (placeholder quotes) | Built + working; content is a placeholder (D80) | 0 (0) | `screens/customer-1440-policies_testimonials.jpg` `screens/customer-390-policies_testimonials.jpg` |
| customer | `/pay/:id` | Demo payment | Built + working | 0 (0) | `screens/customer-1440-pay_id.jpg` `screens/customer-390-pay_id.jpg` |
| customer | `/order/:id` | Order status (own device) | Built + working | 0 (0) | `screens/customer-1440-order_id.jpg` `screens/customer-390-order_id.jpg` |

### Website billing (salesperson, signed in)
| Route | Status | Screenshots |
|---|---|---|
| `/` | Built + working (market billing; see IMPACT C4) | `screens/billing-1440-home.jpg` `screens/billing-390-home.jpg` |
| `/shop` | Built + working (market billing; see IMPACT C4) | `screens/billing-1440-shop.jpg` `screens/billing-390-shop.jpg` |

## 2. Backend

### Endpoints (146)
Called by: **OPS** = a screen in `apps/web`; **Website** = the shop's server bridge. Matched by method and path in the code.

| Method | Path | Called by |
|---|---|---|
| GET | `/` | **no screen** |
| GET | `/audit-logs` | OPS |
| POST | `/auth/login` | OPS, Website |
| POST | `/auth/logout` | OPS, Website |
| POST | `/auth/refresh` | OPS, Website |
| GET | `/batches` | OPS, Website |
| POST | `/batches` | OPS |
| GET | `/batches/:id` | **no screen** |
| PATCH | `/batches/:id` | **no screen** |
| GET | `/batches/:id/card` | OPS |
| GET | `/batches/:id/production` | OPS |
| POST | `/batches/:id/production` | OPS |
| POST | `/batches/:id/production/:productionId/pack` | OPS |
| GET | `/batches/:id/stock-summary` | **no screen** |
| GET | `/batches/stock-summary` | **no screen** |
| GET | `/bulk-batches` | OPS |
| POST | `/bulk-batches` | OPS |
| GET | `/bulk-batches/:id` | OPS |
| PATCH | `/bulk-batches/:id` | **no screen** |
| POST | `/bulk-batches/:id/pack` | OPS |
| POST | `/bulk-batches/:id/wastage` | OPS |
| GET | `/customers` | OPS, Website |
| POST | `/customers` | OPS, Website |
| GET | `/customers/:id` | **no screen** |
| PATCH | `/customers/:id` | OPS |
| GET | `/customers/:id/history` | **no screen** |
| POST | `/customers/:id/merge` | OPS |
| GET | `/customers/:id/possible-duplicates` | OPS |
| GET | `/customers/:id/profile` | OPS |
| GET | `/customers/search` | **no screen** |
| GET | `/dispatches` | OPS |
| POST | `/dispatches` | OPS |
| GET | `/dispatches/:id` | OPS |
| PATCH | `/dispatches/:id/status` | OPS |
| GET | `/farmer-market/market-days` | OPS, Website |
| POST | `/farmer-market/market-days` | OPS |
| GET | `/farmer-market/market-days/:id` | OPS |
| PATCH | `/farmer-market/market-days/:id` | OPS |
| GET | `/farmer-market/market-days/:id/product-totals` | OPS |
| PATCH | `/farmer-market/market-days/:id/status` | OPS |
| GET | `/farmer-market/market-days/:id/stock-lines` | OPS, Website |
| POST | `/farmer-market/market-days/:id/walk-in` | OPS, Website |
| GET | `/farmer-market/market-days/:marketDayId/market-stocks` | OPS |
| GET | `/farmer-market/market-days/:marketDayId/orders` | OPS |
| POST | `/farmer-market/market-movements` | OPS |
| POST | `/farmer-market/market-stocks` | OPS |
| POST | `/farmer-market/order-items` | OPS |
| POST | `/farmer-market/orders` | OPS |
| GET | `/farmer-market/orders/:id` | **no screen** |
| GET | `/health` | **no screen** |
| GET | `/inventory/batches/:batchId/stock-movements` | **no screen** |
| POST | `/inventory/opening-stock/import` | OPS |
| GET | `/inventory/opening-stock/template` | OPS |
| GET | `/inventory/stock-movements` | OPS |
| POST | `/inventory/stock-movements` | OPS |
| GET | `/inventory/stock-movements/:id` | **no screen** |
| GET | `/invoices` | OPS |
| POST | `/invoices` | OPS |
| GET | `/invoices/:id` | OPS |
| GET | `/invoices/:id/pdf` | OPS |
| GET | `/orders` | OPS, Website |
| POST | `/orders` | OPS, Website |
| GET | `/orders/:id` | OPS, Website |
| PATCH | `/orders/:id/status` | OPS |
| GET | `/orders/availability` | OPS, Website |
| GET | `/packagings` | OPS |
| POST | `/packagings` | OPS |
| GET | `/packagings/:id` | OPS |
| GET | `/packagings/:id/batch-options` | OPS |
| PATCH | `/packagings/:id/status` | OPS |
| GET | `/payments` | OPS |
| POST | `/payments` | OPS, Website |
| GET | `/payments/:id` | OPS |
| PATCH | `/payments/:id` | OPS |
| GET | `/payments/:id/history` | OPS |
| GET | `/payments/dues` | OPS |
| GET | `/payments/dues/export/csv` | OPS |
| GET | `/products` | OPS, Website |
| POST | `/products` | OPS |
| GET | `/products/:id` | **no screen** |
| PATCH | `/products/:id` | OPS |
| GET | `/raw-material-references` | OPS |
| POST | `/raw-material-references` | OPS |
| GET | `/raw-material-references/materials` | OPS |
| GET | `/reports/customer-history` | OPS |
| GET | `/reports/daily-summary` | OPS |
| GET | `/reports/employee-activity` | OPS |
| GET | `/reports/export/customer-history/csv` | OPS |
| GET | `/reports/export/daily-summary/csv` | OPS |
| GET | `/reports/export/day-close/:marketDayId/csv` | OPS |
| GET | `/reports/export/dispatch/csv` | OPS |
| GET | `/reports/export/employee-activity/csv` | OPS |
| GET | `/reports/export/incentive-summary/csv` | OPS |
| GET | `/reports/export/inventory-movements/csv` | OPS |
| GET | `/reports/export/inventory-movements/excel` | OPS |
| GET | `/reports/export/invoices/csv` | OPS |
| GET | `/reports/export/market-day/:marketDayId/csv` | OPS |
| GET | `/reports/export/market-day/:marketDayId/product-totals/csv` | OPS |
| GET | `/reports/export/orders-all-sources/csv` | OPS |
| GET | `/reports/export/orders/csv` | OPS |
| GET | `/reports/export/orders/excel` | OPS |
| GET | `/reports/export/payments/csv` | OPS |
| GET | `/reports/export/payments/excel` | OPS |
| GET | `/reports/export/products/csv` | OPS |
| GET | `/reports/export/products/excel` | OPS |
| GET | `/reports/export/sales-by-product/csv` | OPS |
| GET | `/reports/export/sales/csv` | OPS |
| GET | `/reports/export/sales/excel` | OPS |
| GET | `/reports/export/special-stock-movements/csv` | OPS |
| GET | `/reports/export/stock-attention/csv` | OPS |
| GET | `/reports/export/stock/csv` | OPS |
| GET | `/reports/export/stock/excel` | OPS |
| GET | `/reports/farmer-market` | **no screen** |
| GET | `/reports/incentive-summary` | OPS |
| GET | `/reports/inventory-movements` | OPS |
| GET | `/reports/invoices` | OPS |
| GET | `/reports/orders` | OPS |
| GET | `/reports/payments` | OPS |
| GET | `/reports/pending-payments` | OPS |
| GET | `/reports/print/daily-summary` | OPS |
| GET | `/reports/print/day-close/:marketDayId` | OPS |
| GET | `/reports/print/market-day/:marketDayId` | OPS |
| GET | `/reports/print/packing/:marketDayId` | OPS |
| GET | `/reports/products` | OPS |
| GET | `/reports/sales` | OPS |
| GET | `/reports/sales-by-product` | OPS |
| GET | `/reports/special-stock-movements` | OPS |
| GET | `/reports/stock` | OPS |
| GET | `/reports/stock-attention` | OPS |
| GET | `/reports/website-orders` | OPS |
| GET | `/sales` | **no screen** |
| POST | `/sales` | **no screen** |
| GET | `/sales/:id` | **no screen** |
| PATCH | `/sales/:id/payment` | OPS |
| GET | `/sales/:id/payment-history` | OPS |
| GET | `/sales/payment-report` | **no screen** |
| GET | `/sales/payment-report/export` | **no screen** |
| GET | `/sales/pending-payments` | OPS |
| GET | `/settings` | OPS |
| PATCH | `/settings` | OPS |
| GET | `/users` | OPS |
| POST | `/users` | OPS |
| GET | `/users/:id` | **no screen** |
| PATCH | `/users/:id` | OPS |
| POST | `/users/:id/reset-password` | OPS |
| GET | `/users/me` | OPS, Website |

**125 of 146 are reached from a screen; 21 are not.**

### Endpoints with no screen (21)
Read helpers or older routes, not missing features, except the two edits listed in §1 (batch, bulk batch). `GET /` and `GET /health` are service checks; `/sales*` are the TASK-08 legacy sales routes (sales now come from orders and market billing); single-record GETs (`/batches/:id`, `/customers/:id`, `/products/:id`, `/users/:id`, `/sales/:id`, `/farmer-market/orders/:id`, `/inventory/stock-movements/:id`) are covered by list and detail screens using other routes; `/reports/farmer-market` and `/sales/payment-report*` are superseded by the Reports screen.

## 3. Imports and exports (OPS)

### Imports
| What | Where | Format | Template download | Accepts .xlsx | Columns | Errors understandable? |
|---|---|---|---|---|---|---|
| Opening stock | OPS `/stock/import` (Owner) | CSV, sent as text, up to 500 000 characters | yes, CSV (`GET /inventory/opening-stock/template`) | **no** (`accept=".csv"`) | `sku, batch_number, expiry_date, quantity, note` | mostly yes, per row: "Unknown SKU …", "Expiry date must be a real date as YYYY-MM-DD", "Quantity must be a number above 0", "Batch number repeated in this file"; the header error lists the snake_case column names; no column name per message |
| Pre-orders (Google Form export) | server command `import:history --source preorders` | XLSX | no | yes (command only) | the form's own columns, matched by product name | report file in Markdown; not for the Owner |
| Customer history (receipt book) | server command `import:history` | XLSX | no | yes (command only) | receipt-book sheets | report file; not for the Owner |
| Products | — | — | — | — | — | not built (C5, C6) |
| Customers | — | — | — | — | — | not built |

### Exports
| What | Where | Format |
|---|---|---|
| Daily summary | Reports, Dashboard link | CSV + print |
| Stock attention, Sales by product, Customer history, Pending payments, Invoices, Gift/sample/damage/return, Employee activity | Reports | CSV |
| Orders, all sources | Reports | CSV only |
| Products, Stock, Inventory movements, Orders, Payments, Website orders, Sales | Reports | CSV **and XLSX** |
| Market day sheet, Packing sheet, Day-close sheet | Farmers Market, Reports | print (HTML), CSV for market day and day-close |
| Preparation by product | Farmers Market | CSV |
| Orders report | Orders | CSV |
| Invoices list | Invoices | CSV (+ PDF per invoice) |
| Dispatch | Dispatch | CSV |
| Dues | Payments | CSV |
| Work summary | Activity summary, Dashboard | CSV |
| Stock, Payments, latest market sheet and day-close | Dashboard shortcuts | CSV |
| Opening-stock template | Stock import | CSV |

Excel library in the repo: `exceljs ^4.4.0` (API), used by the 7 XLSX exports and the two command-line importers. Upload size today: the opening-stock CSV is posted as JSON text, capped at 500 000 characters (DTO) under the API's body limit.

## 4. Crawler notes
- Findings: none (see the totals at the top).
- Placeholders seen on the website (by design, D69/D80): `[From Bhini: address]`, `[From Bhini: brand story]`, `[From Bhini: customer quote 1–3]`, `[From Bhini: delivery areas, charges and timelines]`, `[From Bhini: email]`, `[From Bhini: how the products are made]`, `[From Bhini: one line on who we are]`, `[From Bhini: phone]`, `[From Bhini: privacy policy]`, `[From Bhini: product description …]` (2 kinds), `[From Bhini: question]`, `[From Bhini: refund policy]`, `[From Bhini: returns policy]`, `[From Bhini: terms and conditions]`; plus `example` links for Instagram, Facebook, Google review and map, and the 90000 WhatsApp number.
- Known and unchanged: K1 (401 in the OPS console on a full reload, D85).
