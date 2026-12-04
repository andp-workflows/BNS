# Bhini Naturals shop: design spec (source of truth for TASK-17)

The approved design is in `screens/*.dc.html`. The CSS is in `bhini-shop-reference.css`. The board layout and design notes are in `canvas.json`. This file lists every element the build must have. QC ticks each line (see §9).

## 0. How to read the `.dc.html` files

They are plain HTML with inline styles. Treat them as the visual source and copy the layout, spacing, sizes, radii and colours exactly. The template syntax is simple:

| Syntax | Meaning |
|---|---|
| `{{name}}` | A value from the `renderVals()` script at the bottom of the file |
| `<sc-for list="{{items}}" as="p">…</sc-for>` | Repeats the block for each item in the list |
| `<sc-if value="{{flag}}">…</sc-if>` | Shows the block only when the flag is true |
| `<dc-import name="Main" phone="{{ true }}">` | The phone and tablet wrapper files just embed the main page at 390×844 or 834×1112. The **same page** renders at every width; the layout changes through container queries |
| `class Component extends DCLogic { renderVals(){…} }` | The sample data and interactions (bag, stepper, filters, billing steps). Rebuild these as React state and real data |
| `/_blob/…` stylesheet link | Equals `bhini-shop-reference.css` |

Ignore `support.js` and the "Design preview · viewing as" toggle on Shop. In the app, the **login role** decides the view.

## 1. Brand rules

**Colours. Use only these; nothing else anywhere:**

| Token | Hex | Use |
|---|---|---|
| sand-500 | #B88A4A | Primary buttons, bag pill, Charge, UPI. Text on it is always **ink** |
| sand-700 | #7A5B2E | Sandal text, links on paper, "Clear all", low-stock text |
| sand-200 | #EAD9BD | Tinted tiles, low-stock badge border |
| sand-100 | #F3E8D3 | Light tint, dividers inside filters |
| leaf-500 | #A3B28A | Logo leaf, success dot, done circle (no white text on it) |
| leaf-700 | #4E5E3E | Dark bands (promo strip, hero, billing header), stepper, search button, selected chip, Cash, links |
| leaf-200 | #DDE4CF | Light green bands (market section, next-market tile), applied-filter chips, selected billing tile |
| leaf-100 | #EDF0E4 | Text on dark green, light tiles |
| paper | #F6F1E7 | Page background, with the paper-grain texture |
| white | #FFFFFF | Cards, header search, panels |
| ink | #1F1D1A | Body text, footer background, "Sold out" badge, text on sandal |
| grey-700 / 600 | #5E5E5E / #6B6B6B | Secondary text |
| grey-300 | #B5B5B5 | Footer small print |
| line | #DED8CC | Borders |
| line-dark | #3A3733 | Footer divider |

- **Forbidden pairings (fail contrast):** white on sand-500, white on leaf-500, sand-500 text on paper, grey-600 text on sand-100.
- **No red anywhere.** States are shown like this:
  - Success: a leaf tint.
  - Warning or low stock: sandal (sand-700 text on white or sand-100).
  - Error or sold out: ink background with a white word and an icon.
  - Form error: a sand-100 box with a sand-700 left bar and an "Error:" prefix.

**Fonts:**
- Display: **Bricolage Grotesque** (500, 700, 800), class `bx-display`.
- Body: **Geist** (400–700).
- Inputs are 16px on touch screens (prevents iOS zoom).

**Patterns** (in the CSS, copy them as they are):
- `bx-paper`: paper grain noise on the page.
- `bx-leafpat`: line-drawn leaves, deep-leaf at 16% opacity.
- `bx-grain`: sandalwood grain waves, deep-sandal at 16%.
- `bx-tri`: triangle geometry, deep-sandal at 18% plus a sandal fill at 8%.

**Shape:**
- Radii: big tiles 28px; cards 22px; panels 18–20px; buttons 12–16px; pills 999px.
- Touch targets are at least 44px; billing buttons are 56–96px.

**Motion** (all switched off under `prefers-reduced-motion`):
- the marquee (30s)
- card lift on hover (−4px plus a leaf shadow)
- tile scale on hover (1.03)
- `bx-pop` on the stepper and badges
- `bx-up` for the bag bar
- `bx-pulse` for "Waiting for payment"
- `bx-press` (scale 0.95 on tap)

## 2. Responsive rules (automatic, no separate apps)

Use container queries on `.bx-page`. Never sniff the user agent.

| Tier | Width | Navigation | Product grid | Shop filters | Billing |
|---|---|---|---|---|---|
| Phone | ≤600 | Bottom tab bar (Home · Categories · Account · Bag · N); search on its own row | 2 columns | "Filter · N" and "Sort" buttons, which open a bottom sheet | One step at a time: tiles + bottom Charge bar → pay screen → done |
| Tablet | 601–1024 | Bottom tab bar; main nav hidden | 3 columns | Side filters 220px | Bill panel 340px beside the tiles |
| Desktop | ≥1025 | Top nav: Shop all · Soaps · Hair · Face & Body · Lips · Market days | 4 columns | Side filters 260px, sticky | Bill panel 400px beside the tiles |

- `.bx-wide` hides on phones; `.bx-narrow-only` shows only on phones.
- Touch screens (`hover:none`) get no hover effects.
- In the installed app (`display-mode: standalone`):
  - no promo strip and no footer
  - the tab bar always shows
  - safe-area insets are respected for the notch and the home bar
- The bag bar floats above the tab bar: 64px from the bottom on phones, 72px on tablets.
- PWA: the shop has its own manifest (name "Bhini Naturals", theme colour #4E5E3E, background #F6F1E7) and icons made from the leaf logo.

## 3. Shared parts

1. **Promo strip:** leaf-700, 34px tall, a white 13px/500 marquee. Its items are "Handmade in small batches in Pune ✦ Every pack shows its batch and best-before date ✦ Meet us at the farmers market this Sunday" (✦ in leaf-200). The text comes from content config.
2. **Header:**
   - Sticky, paper at 92% opacity with a 12px blur, line border underneath.
   - **Logo:** the leaf SVG (leaf-500 fill, leaf-700 stroke), then "bhini" (Bricolage 800, 26px, ink) and below it "NATURALS" (10px, 700, letter-spacing 0.28em, sand-700).
   - **Desktop nav.**
   - **Pill search:** white, 46px, placeholder "Search henna, hair oil, lip balm…", and a 38px leaf-700 round button with a white magnifier.
   - **Wishlist heart** (desktop).
   - **"Sign in" pill** (desktop): goes to Account.
   - **Bag pill:** sand-500, ink bag icon and count.
3. **Product card** (`bx-card`):
   - White, 22px radius, line border.
   - **Image area:** a pattern on a tint, 220/190/150px tall. While there are no photos, show the product-type SVG from the design (soap, bottle, jar, stick, brush) or the product's initial in Bricolage.
   - **Badges:** "Only N left" (white, sand-700 text, sand-200 border) when 1 ≤ available ≤ 6. "Sold out" (ink with white text) when available is 0.
   - **Heart** top right, in a 34px white circle.
   - **Category label** bottom left, on Shop.
   - **Name** (700, 16/14px).
   - **"size · Best before Mon YYYY"** (12px, grey; the date in leaf-700/600).
   - **Price** "₹N" (17px, bold).
   - **ADD button:** 38px, leaf-700 outline, letter-spacing 0.04em. It turns into a **− qty +** stepper (leaf-700 fill, white text, `bx-pop`), which is capped at the available amount. Sold out shows a grey "Sold out" chip instead.
4. **Floating bag bar** (phone and tablet, only when the bag has items):
   - leaf-700, 54px, radius 16.
   - Left: "N items · ₹total", with "Delivery charges at checkout" below in leaf-200.
   - Right: "View bag →".
5. **Bottom tab bar:** white, line top border, 4 tabs at least 48px tall. The active tab is leaf-700 at weight 800 with a leaf-200 icon fill; the others are grey.
6. **Footer:**
   - Ink background, line-coloured text.
   - Brand line: "Natural care, made by hand in Pune."
   - Columns: **Shop** (All products, Soaps, Hair care & dye, Face, body & lips), **Help** (Track my order, Shipping policy, Returns, Privacy & terms), **Contact** (phone, email and address from config, then "Staff sign in →" in leaf-500).
   - Bottom row: "© 2026 Bhini Naturals" and "Secure payments by [gateway]".

## 4. Home (`Main.dc.html`)

Top to bottom:

1. Promo strip.
2. Header.
3. **Bento hero.** Desktop grid is 1.25fr 1fr 1fr, two rows of 240px; phone is 2 columns; tablet is 2 columns.
   - **Main tile:** leaf-700 with the leaf pattern brightened. Contents:
     - pill "FRESH BATCHES EVERY WEEK" (leaf-200 / leaf-700)
     - H1 "Small-batch care,<br>made fresh in Pune." (white, 68/50/40px)
     - paragraph (leaf-100)
     - buttons "Shop now →" (sand-500, 52px) and "Market days" (outline leaf-200)
   - **Featured product tile:** sand-200 with grain, a bottle illustration, and a white caption "Hair Oil · from ₹145 / Best before Aug 2027". It links to that product and its data is live.
   - **Next market tile:** leaf-200. Label "NEXT MARKET", then the big "Sun 22" and the venue. The data is live from market days.
   - **Wide tile:** white, triangle pattern. "Best-before on every pack" and "See the batch before you buy.", with a calendar-check icon in a sand-100 rounded square.
4. **Shop by category:**
   - H2 and "See all →".
   - 6 round tiles, each with a pattern, its initial, name and count: Soaps, Face & Body, Hair Care, Hair Dye, Lipsticks, Bamboo. On phones they become a horizontal scroll with snapping.
   - Then a "Shop by routine" chip row: Bath time, Hair day, Natural hair colour, Lips, Zero-plastic swaps. These map to category or tag filters.
5. **Fresh this week:**
   - Eyebrow "LIVE FROM OUR STOCK", H2, "View all products →".
   - A grid of 8 live product cards.
6. **Market section** (`#market`):
   - leaf-200 with the leaf pattern.
   - Left: "FARMERS MARKET", H2 "Smell it. Try it.<br>Take it home.", and the paragraph about cash, UPI and card, and the same stock.
   - Right: the next 3 market days as rows, each with a leaf-700 date block (day of week and date), the venue and the time. The data is live.
7. **Recently viewed:** a horizontal scroll of 200px mini cards, stored on the device. Hide the section when it's empty.
8. **Trust row:** 4 tiles.
   - Small batches, tracked
   - Best-before on every pack
   - Secure UPI & card payments
   - Handmade in Pune
9. Footer, bag bar, tab bar.

## 5. Shop / listing (`Shop.dc.html`, customer view)

- Header without the main nav.
- Breadcrumb (desktop): Home / {category}.
- H1 {category or "All products"} and "{N} products".
- **Category chips** in a row: All, Soaps, Hair Care, Hair Dye, Lips, Face & Body, Bamboo. The selected chip is leaf-700 with white text.
- **Phone:** "Filter · N" and "Sort: …" buttons. Each opens a bottom sheet with the same filters and sort options.
- **Side filters** (tablet and desktop), a white panel with radius 20:
  - "Filters" and "Clear all" (sand-700)
  - Category checkboxes with counts
  - Availability: "In stock only"
  - Price: Under ₹150 / ₹150–₹300 / Above ₹300
  - Pack sizes as pills
  - All filters really filter.
- **Applied-filter chips** (leaf-200, "label ✕"), and on desktop a "Sort by" select: Featured, Price low to high, Price high to low, Name.
- Product grid.
- **Empty state:** "Nothing matches these filters." and a "Clear filters" link.
- **Search:** results come from the header search, through `?q=`.

## 6. Product (`Product.dc.html`)

- On phones: a back button, the search bar and the bag. On desktop: the header and the breadcrumb Home / Category / Product.
- Two columns on desktop (1.1fr / 1fr, gap 52); one column on phones.
- **Gallery:** sand-200 with grain, 540/440/350px tall. A heart button, and a "Tap to zoom" hint.
- **Category eyebrow**, H1 (46/38/32px), price.
- **Size selector:** cards, each showing its size and price, for example 45 g ₹145 · 90 g ₹235 · 180 g ₹410. The sizes are that product's variants; if the product master stores sizes as separate products, group them by name.
- **Stock line:** "In stock", "Only N left" or "Sold out", and "Best before Mon YYYY".
- **Delivery pincode check:** an input and a "Check" button, with the result from the configured serviceable pincodes and charges.
- **Quantity stepper** (− n +, 54px) and the big "Add to bag · ₹lineTotal" button (sand-500, ink text).
- **Badges:** Handmade · Small batch · Made in Pune.
- **Accordion sections:** About this product, Ingredients, How to use, Shipping & returns. The text comes from content config, with a placeholder when missing.
- **"Goes well with":** 4 related products from the same category.
- **Phone:** a sticky bottom bar with the stepper and "Add to bag · ₹N".

## 7. Checkout (`Checkout.dc.html`)

- A minimal header: back, logo and "Secure checkout". A step indicator: ✓ Bag · 2 Details · 3 Pay.
- H1 "Checkout", and the line "No account needed. We use your mobile number to find your orders."
- **Contact:** mobile number with a fixed +91 prefix (10 digits, validated), and full name.
- **Delivery address:** address, pincode (validated against the serviceable list) and city.
- **Pay with:** radio cards. UPI ("GPay · PhonePe · Paytm"), Card ("Visa · Mastercard · RuPay"), Netbanking ("All major banks"). The note below: "Paid securely through [gateway]. Orders are packed and dispatched after payment."
- **Order summary** (sticky aside on desktop; first on phones):
  - "Your bag · N items" and "Edit"
  - lines: name · size, qty, price, and a low-stock note ("only 6 left")
  - Items, Delivery, Total
- **"Pay ₹N with {method}":** the main button. On phones it sits in a sticky bottom bar.
- **After paying:** an order confirmation page with the order number, the items, the payment status and "Track my order". Not drawn on the canvas; build it in the same style.
- **Track order** (Account tab): enter mobile number and order number, and see the status timeline: Placed → Confirmed → Packed → Dispatched → Delivered, plus the payment status.

## 8. Salesperson billing (`Shop.dc.html` staff view; `BillingDesk`, `BillingTablet`, `BillingPhone`)

The login decides the view: Staff or Owner sees billing, customers see the shop.

- **Billing header** (leaf-700):
  - avatar with initials (sand-500 / ink)
  - the market name, and the date · staff name (Staff)
  - a "Locked" pill when the day is locked
  - 3 step pills: "1 · Tap items", "2 · Charge", "3 · Pay". The current step is sand-500 with ink text; done steps are leaf-200 with leaf-700 text; later steps are white at 14% opacity.
- **Category chips.**
- **Tile grid:** 150px minimum per tile on desktop and tablet, 3 columns on phones. Each tile is 118px tall, radius 18, and shows:
  - name (800), batch code (leaf-700)
  - price, and "size · N at stall"
  - when added: a leaf-200 background, a 2px leaf-700 border, and a qty badge (`bx-pop`)

  Tiles come from that market day's **stock lines (product + batch)**. Tapping adds one, capped at the stall quantity.
- **Bill panel** (tablet and desktop, at the right):
  - "Current sale" and "Clear"
  - lines, each with "−", "N × name size" and the amount
  - empty state: "Tap products to start a sale."
  - the item count and a big total (36px)
  - "Charge ₹N", 64px. Sand-500 when there are items, the line colour when empty.
- **Phone:** a bottom bar with a bin icon button and "N items · Charge ₹N".
- **Pay step:**
  - "← Edit items"
  - a sand-100 grain card with the item count, a 52px total and the lines
  - "How is the customer paying?"
  - a 2-column grid: **Cash** (leaf-700, white text, 96px), **UPI QR** (sand-500, ink text, 96px), **Card (HDFC machine)** (white, 72px), **Pay later (pending)** (white, sand-700 text, 72px)
- **UPI QR step:**
  - "Show this to the customer"
  - a white card with the QR code, a 38px amount and "Bhini Naturals · amount fixed · [gateway]"
  - a pulsing "Waiting for payment…"
  - with no gateway configured, show **"Payment received"** (a staff confirm) instead of polling
  - "Customer paid cash instead"
- **Done step:**
  - a 104px leaf-500 circle with the leaf pattern and an ink tick
  - "Sale saved", "₹N · mode"
  - "Stall stock is updated. Pending amounts show in Dues for the owner."
  - "Next customer →" (sand-500, 60px)
- **3 taps for a cash sale:** tap a product → Charge → Cash.

## 9. QC checklist

QC must produce a design-parity table with every row from §3–§8: present / matches / screenshot at 390, 834 and 1440.
