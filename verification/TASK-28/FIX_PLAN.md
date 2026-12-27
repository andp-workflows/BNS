# Fix plan: a prompt to myself

Branch `task/27-client-review`. Website first (what Amrita sees), then the staff system. Never market data, never invented reviews, palette lock on. Tick here and in PROGRESS.md.

- [x] **G1 Band** (broken). `chrome.tsx`, `shop.css`, `shop.config.ts`. Why: TASK-28 §4.2, S 15:54. Take the TASK-23 band, fix its loop too (it jumps 12 px) and "Play" that does nothing while it has the focus; text for screen readers under reduced motion. leaf-700, white, 48 px, below the header and directly above the hero. Test: E52, E53.
- [x] **G2 Carousel "Our products"** (missing). New `carousel.tsx`, Home below the hero. Why: S 15:17, F 56:26. Live OPS list, in stock first. Test: E54, E55, E56.
- [x] **G3 "You may also like"** (partial). `product-view.tsx`, same carousel, smaller, same category first. Why: §4.1. Test: E57, E04.
- [x] **G5 Photos** (missing). Files in `apps/shop/public/products/` are used by themselves. Why: S 16:00. Test: unit tests, one build with a made-up picture.
- [x] **G4 Reviews on Home** (partial). Strip below the products, placeholders from the config until she sends real ones. Why: S 14:44, F 56:12. Test: E58.
- [x] **G6 Activity names** (partial). `activity/page.tsx`. Why: TASK-26. Test: C18.
- [x] Decisions D127–D131. UX12–UX14. Before and after pictures at 390, 834, 1440.
