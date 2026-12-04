# TASK-17 · Design parity (DESIGN_SPEC §1–§8)

Screens in `screens/`: `cmp-<screen>-<width>.jpg` = the approved design (left, drawn from `docs/design/shop/screens/*.dc.html` with its own sample data) next to the shop (right, live demo data); `<screen>-<width>.jpg` = the shop alone; `<screen>-<width>-view.jpg` = one screenful; `x-…` = states the canvas does not draw; `e2e/…` = taken by the end-to-end tests. Widths 390, 834 and 1440 exist for every screen named here, so the width is left out below. In full-page shots the sticky bars appear part-way down; that is the screenshot tool, and the design side shows the same.

Result: **M** matches · **E** matches with an exception explained at the end.

## §1 Brand, §2 Responsive

| # | Spec line | Present | Result | Evidence |
|---|---|---|---|---|
| 1.1 | 16 palette colours only | yes | M | `pnpm --filter shop lint` (both palette checks); no other hex in 60+ files |
| 1.2 | Forbidden pairs never used | yes | M | axe contrast on 72 screens; grey-700 used on sand-100 |
| 1.3 | No red; success leaf, warning sandal, sold out ink, form error sand-100 + sand-700 bar + "Error:" | yes | M | E06; `e2e/checkout-errors-1440.png`, `x-track`, `x-product-sold-out`, `x-product-low` |
| 1.4 | Bricolage Grotesque (with optical size) and Geist, 16 px inputs on touch | yes | M | all `cmp-…` |
| 1.5 | Paper grain, leaf, grain, triangle patterns | yes | M | `cmp-home`, `cmp-product` |
| 1.6 | Radii, pills, 44 px targets, 56–96 px billing buttons | yes | M | E26; `cmp-bill-pay` |
| 1.7 | Motion list, all off under reduced motion | yes | E1 | E26 |
| 2.1 | Phone ≤600, tablet 601–1024, desktop ≥1025 by container width | yes | M | E22 (600/601/1024/1025) |
| 2.2 | Grid 2 / 3 / 4 columns; filters sheet / 220 / 260 px sticky | yes | M | E22; `cmp-shop` |
| 2.3 | Tab bar on phone and tablet, top nav on desktop | yes | E2 | E22; `cmp-home` |
| 2.4 | Touch screens: no hover effects | yes | M | CSS `hover:none`; E26 |
| 2.5 | Installed app: no promo, no footer, tab bar always, safe areas | yes | M | E23; `e2e/installed-*-390.png` |
| 2.6 | Bag bar 64 / 72 px from the bottom, above the tab bar | yes | M | E22; `home-390-view`, `home-834-view` |
| 2.7 | Manifest (name, theme, background) and leaf icons | yes | M | E21; `apps/shop/public/` |

## §3 Shared parts

| # | Spec line | Present | Result | Evidence |
|---|---|---|---|---|
| 3.1 | Promo strip: leaf-700, 34 px, 13/500 marquee, ✦ leaf-200, text from content | yes | M | `cmp-home` |
| 3.2 | Header: sticky, 92% paper, blur, line | yes | M | `cmp-home` |
| 3.3 | Logo leaf + "bhini" + "NATURALS" | yes | M | `cmp-home` |
| 3.4 | Desktop nav (Shop all · Soaps · Hair · Face & Body · Lips · Market days) | yes | M | `cmp-home-1440` |
| 3.5 | Pill search 46 px with a 38 px leaf-700 button | yes | M | `cmp-home`, E02 |
| 3.6 | Wishlist heart (desktop), Sign in pill, bag pill | yes | M | `cmp-home-1440`, E02 |
| 3.7 | Product card: 22 px, pattern image 220/190/150, illustration or initial | yes | M | `cmp-home`, `cmp-shop` |
| 3.8 | "Only N left" (1–6), "Sold out" (0) | yes | M | E05; `cmp-shop` |
| 3.9 | Heart in a 34 px circle; category label on Shop | yes | M | `cmp-shop` |
| 3.10 | Name, "size · Best before Mon YYYY", price | yes | E3 | `cmp-shop` |
| 3.11 | ADD → − qty + stepper, capped; sold-out chip | yes | M | E05; `home` |
| 3.12 | Floating bag bar with "Delivery charges at checkout" and "View bag →" | yes | M | `home-390-view`, `home-834-view` |
| 3.13 | Bottom tab bar, 4 tabs, active leaf-700 800 with leaf-200 fill | yes | M | `cmp-shop-390` |
| 3.14 | Footer: ink, 3 columns, contact, "Staff sign in →", bottom row | yes | E4 | `cmp-home` |

## §4 Home

| # | Spec line | Present | Result | Evidence |
|---|---|---|---|---|
| 4.1 | Bento grid 1.25/1/1 × 240; 2 columns on tablet and phone | yes | M | `cmp-home` |
| 4.2 | Main tile: pill, H1 68/50/40, paragraph, two buttons | yes | M | `cmp-home` |
| 4.3 | Featured product tile, live, linked | yes | M | E01; `cmp-home` |
| 4.4 | Next market tile, live | yes | M | E01; `cmp-home` |
| 4.5 | "Best-before on every pack" tile | yes | M | `cmp-home` |
| 4.6 | 6 round categories with live counts; snap scroll on phones | yes | M | E01; `cmp-home` |
| 4.7 | Shop by routine chips | yes | M | E02; `cmp-home` |
| 4.8 | Fresh this week: 8 live cards | yes | M | E01 |
| 4.9 | Market section with the next 3 days, live | yes | E5 | E01; `cmp-home` |
| 4.10 | Recently viewed, on the device, hidden when empty | yes | M | E04; `x-recent` |
| 4.11 | Trust row, 4 tiles | yes | M | `cmp-home` |

## §5 Shop

| # | Spec line | Present | Result | Evidence |
|---|---|---|---|---|
| 5.1 | Header without the main nav; breadcrumb; H1 and count | yes | M | `cmp-shop` |
| 5.2 | Category chips, selected leaf-700 | yes | M | `cmp-shop`, `x-shop-filtered` |
| 5.3 | Phone: Filter · N and Sort buttons → bottom sheets | yes | M | E03; `e2e/sheet-filter-390.png`, `e2e/sheet-sort-390.png` |
| 5.4 | Side filters: category with counts, in stock, 3 prices, pack pills, Clear all; all filter | yes | M | E02; `cmp-shop-1440` |
| 5.5 | Applied-filter chips; Sort by select | yes | M | E02; `x-shop-filtered` |
| 5.6 | Empty state with Clear filters | yes | M | E02; `x-shop-empty` |
| 5.7 | Search through `?q=` | yes | M | E02 |

## §6 Product

| # | Spec line | Present | Result | Evidence |
|---|---|---|---|---|
| 6.1 | Phone: back, search, bag; desktop: header and breadcrumb | yes | E6 | `cmp-product` |
| 6.2 | Two columns 1.1/1, one on phones | yes | M | `cmp-product` |
| 6.3 | Gallery 540/440/350, heart, Tap to zoom | yes | M | E04; `cmp-product` |
| 6.4 | Eyebrow, H1 46/38/32, price | yes | M | `cmp-product` |
| 6.5 | Size cards with prices, switching price | yes | M | E04 |
| 6.6 | Stock line and best before | yes | M | `cmp-product`, `x-product-low`, `x-product-sold-out` |
| 6.7 | Pincode check from configuration | yes | M | E04 |
| 6.8 | Stepper and "Add to bag · ₹total" | yes | M | E04 |
| 6.9 | Badges; four accordions with placeholders | yes | M | `cmp-product` |
| 6.10 | Goes well with: 4 related | yes | M | E04; `cmp-product` |
| 6.11 | Phone sticky bar | yes | M | `product-390-view` |

## §7 Checkout, confirmation, tracking

| # | Spec line | Present | Result | Evidence |
|---|---|---|---|---|
| 7.1 | Minimal header, Secure checkout, steps ✓ Bag · 2 Details · 3 Pay | yes | M | `cmp-checkout` |
| 7.2 | H1 and "No account needed…" | yes | M | `cmp-checkout` |
| 7.3 | Contact with fixed +91, 10 digits checked | yes | M | E06 |
| 7.4 | Address, pincode (checked against the list), city | yes | M | E06 |
| 7.5 | Pay with: 3 radio cards and the note | yes | M | `cmp-checkout` |
| 7.6 | Summary: lines, low-stock note, Items / Delivery / Total, Edit; first on phones, sticky on desktop | yes | E7 | `cmp-checkout` |
| 7.7 | "Pay ₹N with …"; sticky bar on phones | yes | M | `cmp-checkout`, `checkout-390-view` |
| 7.8 | Confirmation: number, items, payment, Track my order | yes | M | E07; `x-order` |
| 7.9 | Track order with the 5-step timeline and payment status | yes | M | E12; `e2e/track-390.png`, `x-track` |
| 7.10 | Demo payment page, clearly "Demo", fail and retry | yes | M | E07, E09; `x-demo-pay`, `e2e/demo-fail-1440.png` |

## §8 Salesperson billing

| # | Spec line | Present | Result | Evidence |
|---|---|---|---|---|
| 8.1 | The login decides the view | yes | M | E14, E19 |
| 8.2 | Header: initials, market, date · name (Staff), Locked pill, 3 step pills | yes | E8 | `cmp-bill-tap`, `cmp-bill-pay` |
| 8.3 | Category chips | yes | M | `cmp-bill-tap` |
| 8.4 | Tiles 150 min / 3 on phones, 118 px, batch code, "size · N at stall", selected leaf-200 + badge, capped | yes | M | E15, E17; `cmp-bill-tap` |
| 8.5 | Bill panel: Current sale, Clear, lines, empty state, 36 px total, Charge 64 px | yes | E9 | `cmp-bill-tap-834`, `cmp-bill-tap-1440` |
| 8.6 | Phone bottom bar: bin + "N items · Charge ₹N" | yes | M | `cmp-bill-tap-390` |
| 8.7 | Pay step: Edit items, sand card, 52 px total, 2×2 buttons | yes | M | `cmp-bill-pay` |
| 8.8 | UPI QR step: placeholder QR, amount, waiting, Payment received, paid cash instead | yes | E10 | `cmp-bill-qr` |
| 8.9 | Done: 104 px circle, Sale saved, line, note, Next customer | yes | M | `cmp-bill-done` |
| 8.10 | 3 taps for a cash sale | yes | M | E15 |
| 8.11 | Pay later (not drawn): name, phone, amount, same as OPS | yes | M | E16; `x-bill-later` |

**78 rows: 78 present. 68 match; 10 match with an exception:**

- **E1 (motion):** "Waiting for payment…" pulses its dot, not the words: fading the words drops them to 2.4:1 contrast (axe serious).
- **E2 (tab bar):** the product page and checkout have their own sticky button on phones, as drawn, so the tab bar shows there on tablets and in the installed app only. The reference CSS's rule to hide the tablet nav could not work (a container cannot match itself), so the canvas shows it; the shop hides it as §2 says.
- **E3 (best before on sold-out cards):** no batch is in stock, so there is no date to show; the canvas shows a sample date.
- **E4 (footer):** shown on home, account and policy pages; not on shop, product, checkout and billing, as drawn. Contact shows "[From Bhini: …]" placeholders. Links are 44 px tall on touch screens.
- **E5 (market hours):** OPS stores a date and a venue only, so the hours are a placeholder from the content file.
- **E6 (phone search on product):** the spec text asks for a search bar, the canvas does not draw it; built as the spec says.
- **E7 (Edit):** opens − and + in the summary, so a customer can change or remove a line there. Secondary text in the summary is grey-700, because grey-600 on sand-100 is a forbidden pair.
- **E8 (sign out):** a sign-out button was added beside the Locked pill (the brief asks for one; the canvas has none). "Locked" shows while selling, as drawn and as OPS works (D72).
- **E9 (tablet bill panel):** 340 px as the spec says; the reference CSS's rule order makes the canvas draw 400 px.
- **E10 (QR step):** a Back button and one line saying the QR is a placeholder were added under the drawn buttons, so a salesperson isn't stuck.
