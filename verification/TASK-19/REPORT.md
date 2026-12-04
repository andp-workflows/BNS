# TASK-19 report: official logo, website from Amrita's sketch, Farmers Market screens (closed by TASK-21, 30 Nov 2026)

## 1. Done
Done. Branch `task/19-ui-ux` (code `c6dd61c`, evidence `92a08ae`), merged into `in-progress` by TASK-21 WP-A; pushed hash in `verification/TASK-21/REPORT.md`.

## 2. What changed (before → after; screenshots in `screens/`)
- **Official logo** everywhere: OPS login, sidebar, tablet rail (mark), phone bar, app icons; website header (centred), footer (white on ink), checkout, billing; share image; print sheets and invoice PDF in ink. Traced from the 187 px PNG (D81, supersedes D58). `screens/logo/`.
- **Website header from the sketch:** logo centred, search top left, wishlist + Login + bag top right, menu Home · Shop · About Us · Contact; phones: tab bar Home · Shop · About · Contact. `screens/shop/home-*.png`.
- **Fixed dock:** Reviews tab (left edge) → Testimonials, Instagram + Facebook (bottom left), Chat = WhatsApp link (bottom right); raised above the tab bar, bag bar and sticky buttons; not on checkout, payment or billing.
- **New pages:** About, Contact (details, WhatsApp, map link), FAQs (accordion), Testimonials (placeholders), Terms & Conditions, Refund Policy; Shipping & Returns combined; footer quick links in the sketch order; `/policies/returns` redirects.
- **OPS Farmers Market:** what each state allows; send stock to a market (batch chosen by hand); add a pre-order; record gift, sample, damage, return. Closes six of the seven TASK-18 gaps.
- **Links:** OPS "View website" (`NEXT_PUBLIC_SHOP_URL`); billing "Open staff system" (`SHOP_OPS_WEB_URL`). Customer page shows ₹ once. Staff dashboard with role breadcrumb (asked for on 26 Nov).

## 3. Sketch parity
17 of 17 items present (`sketch-parity.md`).

## 4. Tests
- At `82f42fe` (chain on 26 Nov): OPS 17/17 suites 136/136 + TASK18 5/5; API unit 229; shop unit 43/43; shop e2e 33/33 (axe 54 pages + 33 billing/payment screens, 0 serious or critical); typecheck, lint, palette, builds; OPS sweep 120 views, 0 differences in the measured checks (layout, axe, touch, errors); market e2e 6/7 (M7 hit the OPS login limit; fixed in `c6dd61c`).
- Final rerun at `92a08ae` (code as `c6dd61c`; TASK-21 WP-A, 30 Nov): **all green**. Market e2e 7/7 (M7 fix confirmed); click crawler 186 visits, 840 clicks, 81 links, 0 findings; shop unit 43/43; shop e2e 33/33; OPS sweep 120 views, 0 differences and 0 problems against the TASK-18 baseline (only the known K1 401, D85); OPS 17/17 suites 136/136 + TASK18 5/5; API unit 229; API, web and UI typecheck, lint (palette) and builds all exit 0.

## 5. Decisions
| ID | Decision |
|---|---|
| D78 | Chat = a plain WhatsApp link (no integration); Parth to confirm against the BRD exclusion |
| D79 | Reviews = static testimonials + an external "Review us" link (BRD excludes ratings and reviews) |
| D80 | Content Amrita still has to send (links, numbers, About, contact, FAQs, testimonials, T&C, refund) |
| D81 | Logo traced from the official PNG (supersedes D58) |
| D82 | No contact form (needs a backend) |
| D83 | Customer on a market gift: needs an API change, not built |
| D84 | Edit or cancel a pre-order: needs an API change, not built |
| D85 | K1 401 left as it is |

## 6. Content still needed from Amrita
Instagram and Facebook links, WhatsApp number, Google review link, About text, phone, email, address, map link, FAQs, testimonials, T&C, refund policy, the original logo vector.

## 7. Skipped
- WP-19.E (parked OPS polish branch): not done; optional, and risky for the demo.
- Real-phone test: not done.
