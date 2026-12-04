# Bhini Naturals OPS — User guide

Short, task-by-task. Part 1 is for the Owner, part 2 for Staff. The app works on a phone as well as a computer.
Words in **bold** are the buttons or menu items you will see.

### Finding your way (TASK-15)
- **Computer:** the menu on the left is grouped: **Sell** (Dashboard, Orders, Customers, Farmers Market, Payments), **Make** (Products, Batches, Stock, Stock Movements), **Ship** (Packaging, Dispatch, Invoices) and, for the Owner only, **Owner** (Reports, Activity, Users & Roles, Settings). Your name and **Logout** are at the bottom.
- **Tablet:** the menu is a narrow strip of icons with short names. **Pin full sidebar** opens the full menu and remembers it.
- **Phone:** four tabs at the bottom and **More** for everything else (including **Logout**).
  - Staff tabs: **Home**, **Market**, **Packing**, **Stock**.
  - Owner tabs: **Dashboard**, **Orders**, **Market**, **Dues**.
  - While you type in a form, the tabs step aside so the field and the **Save** button stay visible.
- **Tables on a phone** turn into cards: each row is a card with the column name next to each value.
- **Colours:** errors are shown in a light box starting with "Error:"; expired or blocked items have a dark label with a warning sign; status labels (for example "Open", "Fully packed") always say the status in words.

---

## Part 1 — Owner

### Your daily routine
1. Open **Dashboard**. Check:
   - **Pending dues** (who owes how much, and per market),
   - **Stock** (dark label with a warning sign = expired, sand label with a clock = expiring within 30 days — tap to see which batches),
   - **Market days** (next and last; a "closed with unaccounted stock" flag needs a look),
   - **Today's activity** (what each person recorded today) and **Work summary this month**,
   - **Dispatch** (pending, ready, dispatched, delivered).
2. For a one-page view of any day, open **Reports → Daily Business Summary**, pick the date, and **Print** or **Export CSV**.

### A market day, start to close
1. **Farmers Market → Create Market Day**: date and venue.
2. While it is DRAFT, **Add a pre-order** (customer, products, quantities). Editing or cancelling one is not on screen yet (D84).
3. Look at **Preparation by product**: pre-ordered, sent, extra, short. Anything "short" is highlighted.
4. **Send stock to this market**: product, then the batch (you choose; nothing is picked for you), then the quantity. Print the **Market day sheet** and **Packing sheet**.
5. **Lock (start market)** when you leave. Staff sell with **Market billing** (see Part 2) and record gifts, samples, damage and returns. The boxes at the top say what each state allows.
6. After the market, record **Returned** stock, then **Close day**. If anything is unaccounted, the screen says which line; you can close with a note.
7. The latest closed market appears on the dashboard with "Extra carried".

### Orders, from entry to delivery
1. **Orders → Create Order**: customer and products. The price comes from the product list. "Available" shows stock minus orders not yet packed.
   - A website order for more than is available is refused. A direct order is allowed, with a warning.
2. Record a payment (**Payments**). Change the order to **CONFIRMED**.
3. **Invoices**: create the invoice once a payment is recorded.
4. **Packaging**: Staff choose the batch and quantity for each product and **Save as packed** — stock goes down at that moment.
5. **Dispatch**: ready → dispatched → delivered. A website order is not dispatched until it is fully paid.
6. Cancelling: before packing, anyone can cancel. After packing (not yet dispatched), only you can cancel, and the stock goes back to the same batches. A dispatched order cannot be cancelled.

### Dues
- **Payments → Dues** shows every open amount (orders and market sales), by customer.
- **Collect** records money received; **History** shows every change. Only you can lower an amount already collected.

### Reports
- **Reports**: every report and list downloads as Excel: **Download Excel (.xlsx)** is the main button, **CSV** is next to it (same columns and rows). Excel files open with numbers as numbers (Indian grouping, 1,00,000.00), dates as dd-mm-yyyy and the header row frozen. New: Daily Business Summary, Stock Attention, Sales by Product, Customer Order History, Orders (all sources).
- Market sales keep the price they were sold at (TASK-21). Sales by Product and Customer History show a **Market Value**, the Daily Business Summary a **Sold value** per market. Market lines from before this change carry the price on the day the system was updated (D90).

### Prints and the invoice PDF
- From a market day, under **Print:** — **Market day sheet**, **Packing sheet**, **Day-close sheet**. From Reports: **Daily Business Summary → Print**.
- Every print and the invoice PDF have the Bhini mark and name at the top, headings with a sand line under them and a light sand band behind table headings. They read well on a black-and-white printer.
- In the browser's print window, keep **Background graphics** on to get the light band behind table headings (the sheet is readable either way).
- The invoice shows your business details from **Settings**, the items as a table, and **Total** and **Due** in bold.

### Settings
- **Settings**: business name, address, phone, email and GSTIN printed on invoices; the low-stock level ("a batch at or below N units"); read-only lists of payment modes, roles and categories.
- An empty line uses the server's setting, or is left off the invoice.

### Excel imports (TASK-21): products, opening stock, customers, pre-orders
Menu **Make → Excel imports** (also **Import from Excel** on Products and Customers). Every import has three steps:

1. **Download template**: an Excel file with the right columns. Required columns end with `*`. Row 2, in grey italics, is an example and is never imported. Columns with a fixed choice (SKU, category, unit, approval, Yes/No) have a drop-down list. The second sheet, **How to fill**, explains every column.
2. **Fill it in** in Excel: one row per line, from row 3. Dates can be typed as 2027-03-31 or 31/03/2027. Save as .xlsx (a .csv also works).
3. **Upload** the file and **Check file**. Nothing is saved yet. You see four counts: **New**, **Updated**, **No change**, **Problems**, and every problem as "Row 7, Quantity: must be a whole number above 0". **Download problems (.xlsx)** gives the list to fix in your file. Then **Import N rows**. Rows with problems are skipped; fix them and upload the same file again: rows already imported show **No change**.

| Import | Who | Matched by | Notes |
|---|---|---|---|
| Products | Owner | SKU | New SKU = new product; known SKU = update. Empty cells keep what OPS has. "On website" only for active, APPROVED products. One selling price. |
| Opening stock | Owner | Batch number | One row per batch from the physical count. A batch already in OPS is skipped. |
| Customers | Owner and Staff | Phone (without a phone: the exact name) | Same rules as **Add customer**. |
| Pre-orders | Owner and Staff | Customer on that market day | Choose a **DRAFT** market day first. Rows with the same name and phone become one pre-order. |

Limits: 5 MB and 5,000 rows per file. Screenshots: `verification/TASK-21/screens/` (import steps, dry run, problems).

### Opening stock (one time, from your physical count)
The Excel import above is the easiest way. The older CSV screen still works:
1. **Stock → Import opening stock → Download template**.
2. Fill one row per batch: SKU, batch number, expiry date (YYYY-MM-DD), quantity, note.
3. Upload the file and **Check file**. Each row shows OK, WARNING (for example a past expiry date) or ERROR with the reason.
4. **Confirm import**. Only OK and WARNING rows are imported. Importing the same file again adds nothing.

### Users
- **Users & Roles**: add Staff with their own password; deactivate someone who leaves (they are logged out and cannot log in).

---

## Part 2 — Staff

### Logging in
- Open the app, enter your email and password, **Login**. After ten wrong passwords in a minute you have to wait a minute.

### Packing an order
1. **Packaging**, open the order (**View**), **Mark packed**.
2. For each product choose the **batch** you packed from and the **quantity**. Batches are listed by expiry date; pick the one you actually used.
3. If you used two batches, tap **+ another batch**.
4. **Save as packed** works only when the quantities match the order. Stock goes down when you save.

### Market billing (selling at the stall)
1. **Farmers Market** (phone: **Market** tab), open the **locked** day. **Market billing** appears under the day. (It does not appear on a draft or closed day.)
2. **Tap the products** the customer buys. Each tile is one product **and batch** (the batch code is on the tile); if a product came in two batches, there are two tiles — tap the batch you are handing over. Tap again for more; a tile stops when the stall has no more of that batch. Use the category chips to narrow the tiles.
3. Check **Current sale** (fix a quantity there, or **Clear**), then tap **Charge ₹…**.
4. Choose how the customer pays:
   - **Cash** — saved at once.
   - **UPI** — ask the customer to pay by UPI, then **Payment received**.
   - **Card (HDFC machine)** — saved as an HDFC card payment.
   - **Pay later** — optional name and phone (the phone helps find them in Dues), optional **Amount due** if they paid part now (empty = the whole bill), then **Save as pay later**.
5. **Sale saved** appears; tap **Next customer →**. A cash sale is three taps after the items: **Charge**, **Cash**, **Next customer**.
6. Prices and the bill total are shown to everyone selling (decision D56). Gifts, samples, damage and returns: on the market day in Farmers Market, under "Gift, sample, damage or return" (choose the stock line, what happened, the quantity; for a gift, write the customer in the note). You cannot sell more than was sent.

### Stock movements
- **Stock Movements**: record damage, gift, sample or return with a note where asked.

### Payments
- **Payments → Dues**: find the customer, **Collect**, enter the amount received and the mode, **Save**.

### If something goes wrong
- Read the message on the screen — it says what to fix (for example "Only 2 left in batch …").
- If you entered something wrong, tell the Owner; corrections are recorded with your name.

## Part 3 — The website (shop)

### What customers see
- Products that are **active, approved, switched on for the website and have a price** appear by themselves, with live stock: "Only N left" at 6 or fewer, "Sold out" at 0. The best-before date is the nearest batch that still has stock.
- Sizes with the same product name become one product with a size choice.
- The website shows nothing about the farmers market: prices there are separate (TASK-21, D86). Staff sell at markets only in OPS (**Market billing**, Part 2).
- The header (TASK-19, Amrita's sketch): logo in the middle, menu Home · Shop · Our Story · Contact, search, Login (track an order) and the bag. Reviews, Instagram, Facebook and Chat (WhatsApp link) stay on screen. The footer has the quick links (Shipping & Returns, Privacy Policy, Terms & Conditions, Refund Policy, Testimonials, Review Us, FAQs), **Meet the founder →** and a **Contact us** button that opens email, phone and address with Copy, Write, Call and Map.
- **Our Story** (TASK-21, D87) is one page: the brand story, then **Meet the founder** (photo, name, role, bio, quote). The words and photo come from `about` in `shop.config.ts`; until Amrita sends them they read `[From Bhini: …]`.
- Words, links and policies live in `apps/shop/content/shop.config.ts` (D69, D80).
- Customers need no account. They give a mobile number, name and address, and pay (or, until a gateway is chosen, the order is placed and you confirm payment with them).

### Website orders in OPS
- A website order arrives in **Orders** as WEBSITE. The delivery name and address are in its notes. The order number the customer sees is the first 8 characters OPS shows.
- An unpaid order keeps its units reserved. Record the payment in **Payments**, or cancel the order to free them.
- A website order can't be dispatched until it is paid. Packing works as for any order.
- A known mobile number is linked to the existing customer; a new one creates a customer.

### Track my order
Customers enter their mobile number and order number. Both must match. They see status, items and payment, never a name or address.

