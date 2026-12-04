# TASK-19 · Amrita's landing-page sketch, item by item

Source: `docs/design/task-19/landing-page-sketch-amrita.jpg` (14 Oct 2026). Screenshots in `screens/` (390 = phone, 834 = tablet, 1440 = desktop). Tests: shop e2e E31 (header), E32 (fixed elements), E33 (pages and quick links).

**17 of 17 items present.**

| # | Sketch item | Built | Evidence |
|---|---|---|---|
| 1 | Brand logo at the top, centred | Present: the official logo, centred (E31 measures it) | `screens/shop/home-1440.png`, `screens/logo/shop-header-1440.png` |
| 2 | Cart, top right | Present: the bag pill with its count (sandal style kept) | `screens/shop/home-1440.png`, `home-390.png` |
| 3 | Login, top right | Present: person icon → Track my order + Staff sign in (E31 clicks it) | `screens/shop/home-1440.png`, `account-1440.png` |
| 4 | Menu: Home | Present, centred under the logo; phones and tablets: bottom tab | `screens/shop/home-1440.png`, `about-390.png` |
| 5 | Menu: Shop | Present | same |
| 6 | Menu: About Us | Present → `/about` | `screens/shop/about-1440.png` |
| 7 | Menu: Contact | Present → `/contact` (details, WhatsApp, map link, live market days) | `screens/shop/contact-834.png` |
| 8 | "What u have shared" (main content) | Kept: the approved home page (hero, categories, products, market days) | `screens/shop/home-1440.png` |
| 9 | Reviews tab on the left edge | Present: fixed, vertically centred, sand-500 with ink text → Testimonials | `screens/shop/home-1440.png` |
| 10 | Instagram, fixed | Present: bottom left, round, opens in a new tab | `screens/shop/home-1440.png` |
| 11 | Facebook, fixed | Present: under Instagram | same |
| 12 | Chat, fixed (bottom right) | Present: WhatsApp link (D78) | same |
| 13 | They stay in place while scrolling, on the landing page and the rest of the site | Present on every page except checkout, payment and billing; E32 checks it does not move on scroll and overlaps nothing at 390/834/1440 with and without a bag (42 page views) | `screens/shop/*` |
| 14 | Quick link: Shipping & Returns | Present (footer) | `screens/logo/shop-footer-1440.png` |
| 15 | Quick links: Privacy Policy · Terms & Conditions · Refund Policy | Present: three separate pages | `screens/shop/policies_terms-1440.png`, `policies_refund-1440.png` |
| 16 | Quick links: Testimonials · Review Us | Present: Testimonials page (placeholders), Review Us = external Google link (D79) | `screens/shop/policies_testimonials-1440.png` |
| 17 | Quick link: FAQs | Present: accordion page | `screens/shop/policies_faqs-1440.png` |

Kept from the approved design and not in the sketch: the promo strip, search (top left on desktop, own row on phones), the wishlist on desktop, the Shop and Contact footer columns, "Staff sign in →".
