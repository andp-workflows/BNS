# Client demo (TASK-17)

## Start, stop, reset

Run these in PowerShell from the repository folder. They work even when `node` is not on PATH.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\demo\demo.ps1 start
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\demo\demo.ps1 stop
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\demo\demo.ps1 reset
```

- `start` runs the API (4000), OPS web (5000) and the shop (5100) on the `bhini_demo` database. It uses the production builds already on this laptop; add `-Build` after changing code.
- `reset` **deletes and rebuilds `bhini_demo`** with the sample data below, then run `start` again. It takes about 15 seconds. It signs everyone out.
- The same commands are `pnpm demo:start`, `pnpm demo:stop` and `pnpm demo:reset` where pnpm is on PATH.
- After a laptop restart, only `start` is needed. If the data is from an earlier day, `start` also opens a small market for today, so billing works.
- The scripts refuse every database except `bhini_demo` (and the throw-away test databases). They can never touch `bhini_naturals`.
- **Don't** use the old `start-demo-api.ps1` or `start-demo2-api.ps1` in `C:\temp`: those connect to the live database.

## Addresses and logins (demo only)

| What | Address | Login | Password |
|---|---|---|---|
| Shop (customers) | http://localhost:5100 | none needed | |
| OPS | http://localhost:5000 | `owner@demo.local` (Owner) | `DemoOwner2026` |
| OPS | http://localhost:5000 | `staff@demo.local` (Staff) | `DemoStaff2026` |

These passwords exist only in `bhini_demo` on this laptop, with made-up people and orders. Never use them anywhere real.

Everything works on this laptop only (`localhost`). To show the phone layout, make the browser window narrow, or press F12 and then Ctrl+Shift+M. On a real phone in the same Wi-Fi: `scripts\demo\lan.ps1 -Start` (steps in `verification/TASK-29/PHONE_TEST.md`).

## What is in the demo data

32 products in 6 categories (low stock: Coconut Delight 6, Henna 100 g 3, Lipstick Nude 5; sold out: Minty Salt Bar, Lipstick Rosewood), a market selling today (12 stall lines, one product with two batches), two more markets this weekend, one closed market yesterday, and four website orders: delivered, dispatched, paid and waiting to be packed, and not paid yet.

## 14-minute walkthrough

Use two browser windows: the **shop** in a narrow window (phone width), **OPS** in a wide one signed in as the Owner. Market selling happens in OPS (the website has no staff pages, TASK-21).

| Min | Do | Say |
|---|---|---|
| 0–1 | 1. Shop, phone width: the green band moves under the menu (pause button at its end); in **Our products** swipe once and tap **Add to bag**, then take it out again with **−**; scroll on and tap **Meet the founder →** (Our Story), then the footer's **Contact us**. | "One website for phone, tablet, computer and as an app. Every number is live from OPS." |
| 1–2 | 2. Categories → Hair Care. Filter → In stock only. Sort → Price. | "Filters really filter. Sold out and Only N left come from stock." |
| 2–3 | 3. Open Hair Oil. Change the size: 45, 90, 180 g. Check pincode 411045. | "Sizes, prices and the best-before date are the ones in OPS." |
| 3–4 | 4. Coconut Delight (Only 6 left): add it, press + until it stops at 6, take it back to 2. Add a Hair Oil. | "Nobody can buy more than we have." |
| 4–6 | 5. Bag → Checkout: mobile 90000 00010, any made-up name and address, pincode 411045. Pay with UPI → Demo payment → Pay. | "No account and no password. The payment page is a demo: no money moves." |
| 6–7 | 6. OPS → Orders, **Order List**: the new order is first, Website and paid. **Open**. | "It landed in the same order list, at Product Master prices." |
| 7–8 | 7. On the open order tap **Confirm order**. Packaging → choose the order → **Create Packaging** → **View** → **Mark packed** → choose batch HO-2611 and 1, batch CD-2610 and 2 → **Save as packed**. The shop shows Coconut Delight "Only 4 left", and the order page shows Packed. | "Stock leaves the batch when it is packed. The shop stopped offering those units the moment the order was placed." |
| 8–10 | 8. OPS → **Farmers Market** → today's market → tap the pickup point → **Walk-in sale**: tap a product → Charge → Cash. Done in three taps; the stall stock goes down. | "Market sales happen in OPS, at market prices. Each batch is its own tile, so the sale is tracked by batch. The website never shows market details." |
| 10–11 | 9. OPS Dashboard (Owner): dues, stock, market, today's work. | "Website, market and direct sales in one place." |
| 11–12 | 10. Widen the shop window to tablet and then full width. | "Same screens; only the layout changes." |
| 12–14 | 11. OPS → **Settings → Website** → Top band: change the first message (for example "Fresh batches every week") → **Save**. Reviews → **Add a review**: Synthetic Demo, 5 stars, Hair Oil 90 g, a short text, **Feature on Home** → **Save**. Wait a minute, refresh the shop: the band shows the new message, "What customers say" and the **Reviews** tab show the new review. | "Amrita changes the website herself, no developer needed. Every change is in the activity log." |

## Extra: the website from OPS (TASK-23, 3 minutes)

1. OPS → **Settings → Website**. Show the nine cards and **View on website ↗**.
2. **Founders**: hide Synthetic Founder B → Save; Our Story now says "Meet the founder". Show B again.
3. **Gallery**: switch off "From our workshop" on Home → Save; the strip leaves Home.
4. **Activity**: Record type **Website** lists each change.

## Avoid in the demo

- Don't run `start` while the demo is running; run `stop` first.
- Chat, Instagram, Facebook and Review us open `example` placeholder links until Amrita sends the real ones (D80).

## The full market and order flow (TASK-27, 15 minutes)

The demo has a market for the next Saturday: 2 cars, 4 pickup points, 12 products, 19 pre-orders from a made-up Google Form.
Follow `verification/TASK-27/WALKTHROUGH.md`. Run `reset` afterwards to have it fresh again.

## Extra: Excel instead of CSV (TASK-21, 3 minutes)

1. OPS (Owner) → **Make → Excel imports → Products → Download products template**. Open it: required columns end with `*`, row 2 is a grey example, drop-down lists, a **How to fill** sheet.
2. Fill row 3 with a made-up product (for example `DEMO-SCRUB`, Coffee Scrub, 100 g, 220) and row 4 with a mistake (a price of -5). Save, upload, **Check file**: 1 new, 1 problem, "Row 4, Selling price: must be a number of 0 or more". **Download problems (.xlsx)**.
3. **Import 1 row**. Upload the same file again: 0 new, 1 no change.
4. **Reports → Sales by Product → Download Excel (.xlsx)**: numbers as numbers, Indian grouping, frozen header; **Market Value** comes from the price stored on each market sale.
5. Pre-orders: the weekend markets are still in planning, so **Pre-orders** can be imported for them.

Say: "Amrita fills Excel, not CSV. Nothing is saved until she has seen what will change."

## Links between the two apps

- OPS menu → **View website** opens the shop (`NEXT_PUBLIC_SHOP_URL`).
- Old website staff links (`/staff`, `/staff/login`) open the OPS sign-in (`SHOP_OPS_WEB_URL`). Staff sell only in OPS (D86).

## If they ask

| Question | Answer |
|---|---|
| Is this real data? | No. Products, stock and people here are samples. The real product list and the stock count are waiting for Amrita's approval. |
| Can customers pay now? | The payment step is ready for a gateway; Parth needs to choose one. Until then orders can be taken and payment confirmed by the team. |
| Where are the photos? | Illustrations stand in until Bhini's product photos arrive. |
| Text in square brackets? | Places for Bhini's own words: descriptions, ingredients, policies, contact details, the story. The Owner fills them in OPS → Settings → Website (TASK-23). |
| Are these real reviews? | No. Demo reviews come from "Synthetic …" people. Real reviews are typed in OPS, only with the customer's OK to quote them. |
| Delivery charges? | "Free delivery in Pune" is a demo rule. Amrita decides the areas and charges. |
| Login codes by SMS, ratings and reviews? | Not part of the agreed scope (BRD v1.2 excludes both). Orders are found by mobile number and order number. |
| Can it go live? | It needs hosting, a domain, a gateway choice and the real data. Steps are in `docs/RUNBOOK.md`. |
| Does it change the OPS system? | No. The shop is a separate app that uses OPS the same way staff do. |
