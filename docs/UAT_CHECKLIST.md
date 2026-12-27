# Bhini Naturals OPS — User acceptance checklist

For Amrita and Parth to try in the app before go-live (BRD v1.2). Use test products and test customers, not real ones.
Tick each line when it works as described. Write down anything that does not.

Sign-off: Amrita ____________ date ________   Parth ____________ date ________

## Login and users
- [ ] The Owner logs in and sees the Owner dashboard.
- [ ] The Owner creates a Staff member; the Staff member logs in with their own password.
- [ ] Staff cannot open the Users page and do not see the Reports menu.
- [ ] After a deactivation, that Staff member can no longer log in or keep working.
- [ ] Ten wrong passwords in a minute block further tries for a minute.

## Products
- [ ] The Owner adds a product with size, price and pack weight; Staff can see it but not change the price.
- [ ] A product switched off no longer appears when making an order.
- [ ] Each size of an oil shows as its own product (for example 25 g, 50 g, 100 g).

## Batches, packing and raw materials
- [ ] A bulk batch is recorded (for example 10 kg of oil) and does not show as sellable stock.
- [ ] Packing from the bulk batch into several sizes adds stock for each size and shows how much bulk is left unpacked.
- [ ] Packing more than the bulk left is refused with a clear message.
- [ ] A raw material used (name, quantity, unit) can be noted on a batch and shows on the batch card.
- [ ] The batch card shows who made, owns and packed the batch.

## Stock
- [ ] The Stock page shows quantity per size and per batch, with expired and expiring-soon batches marked.
- [ ] A damage, gift or sample entry lowers stock and asks for a note where required.
- [ ] Stock movements show who did what and when.
- [ ] The Owner imports opening stock from the template: the check shows each row as OK, warning or error, and confirming adds only the good rows.
- [ ] Importing the same file a second time adds nothing.
- [ ] The low-stock level set in Settings changes which batches show as low.

## Farmers market

- [ ] A market day is created with date and venue; the same date can have two venues.
- [ ] Stock sent to the market is recorded; the day is locked before selling.
- [ ] Market billing appears on a locked market day only (not on a draft or closed day).
- [ ] A cash sale takes three taps after the items: Charge, Cash, Next customer; the stall stock goes down.
- [ ] A product sent in two batches shows two tiles, each with its batch code; nothing is picked for you, and each sale lowers its own batch.
- [ ] A tile stops when the stall has no more of that batch; selling more than was sent is refused.
- [ ] UPI asks you to confirm "Payment received"; Card (HDFC machine) saves as an HDFC card payment.
- [ ] Pay later with a phone number appears in Dues as "Walk-in" and the last 4 digits; an Amount due of part of the bill shows only that amount as due.
- [ ] Staff selling see prices and the bill total (D56); the Staff home page still shows no ₹.
- [ ] Gifts, samples, damage and returns at the market are recorded.
- [ ] Closing the day shows any stock not accounted for; the Owner can close with a note.
- [ ] The market day sheet, packing sheet and day-close sheet print correctly.
- [ ] Before the market, Preparation by product shows pre-ordered, sent, extra and short for each product; anything short is highlighted.
- [ ] The market day sheet, packing sheet and day-close sheet each show Totals by product.

## Prints and invoice PDF (TASK-15)
- [ ] Each print (market day, packing, day-close, Daily Business Summary) has the Bhini mark and name at the top, a sand line under each heading and a light sand band behind table headings.
- [ ] The invoice PDF has the mark, your business details from Settings, a sand line under the header, the items as a table and Total and Due in bold.
- [ ] Printed on a black-and-white printer, every print and the invoice are fully readable (headings, table headings, totals, signature lines).
- [ ] A long invoice or sheet continues on a second page with the table headings repeated.

## Orders
- [ ] A direct order is made for a customer; prices come from the product list and cannot be typed.
- [ ] Orders can be found by source, status, date and customer.
- [ ] The order shows its payment, invoice and dispatch status.
- [ ] A website order cannot be dispatched until it is fully paid.
- [ ] The order form shows how much is available (stock minus orders not yet packed).
- [ ] A website order for more than is available is refused with a clear message; a direct order is allowed with a warning.
- [ ] After packing, the Owner can cancel the order and the stock goes back to the same batches; Staff cannot.

## Payments and dues
- [ ] A part payment marks the order "partial" and shows what is still due.
- [ ] Paying more than the order total is refused.
- [ ] The Dues tab shows each customer's total due, including money owed from market sales.
- [ ] Collecting a market amount that was pending clears it from dues.
- [ ] Only the Owner can lower an amount already collected; every change shows in the history.

## Invoices, packing and dispatch
- [ ] An invoice can be made once a payment is recorded; it prints with the business details.
- [ ] An order is packed, made ready, dispatched and delivered, and each step shows who did it.
- [ ] The dispatch list shows what is pending, ready, dispatched and delivered.
- [ ] Packing asks for the batch and quantity of each product (two batches allowed); stock goes down when it is saved.
- [ ] The order shows which batches it was packed from.
- [ ] Invoices print the business details entered in Settings.

## Employee activity
- [ ] The employee summary shows, per person, batches made, packing, market entries, payment updates and orders packed.
- [ ] The counts match what each person actually did that day.
- [ ] No money or incentive value appears (the incentive formula is not set yet).

## Dashboard and reports
- [ ] The Owner dashboard shows total dues, stock with expiry warnings, recent and upcoming market days, the last closed market and dispatch counts.
- [ ] The figures on the dashboard match the Payments, Stock, Market and Dispatch pages.
- [ ] Staff see their home page without any ₹ amounts.
- [ ] Every report on the Reports page downloads as a spreadsheet (CSV) and opens in Excel.
- [ ] The dashboard shows today's activity, the work summary this month and the extra stock carried to the last market.
- [ ] The Daily Business Summary for a day matches what happened that day (orders, packing, money collected, market).
- [ ] Stock Attention, Sales by Product, Customer Order History and Orders (all sources) open and export.

## Navigation (TASK-15)
- [ ] Computer: the left menu is grouped Sell / Make / Ship / Owner; Staff do not see the Owner group; your name and Logout are at the bottom.
- [ ] Tablet: the menu is an icon strip with short names; "Pin full sidebar" opens the full menu and it stays open after a reload.
- [ ] Phone, Staff: bottom tabs Home, Market, Packing, Stock; everything else under More.
- [ ] Phone, Owner: bottom tabs Dashboard, Orders, Market, Dues; everything else under More, including Logout.
- [ ] Phone: tables show as cards with the column name next to each value (totals rows too).
- [ ] Error messages start with "Error:" in a light box; expired and blocked items carry a dark label with a warning sign; status labels say the status in words.

## Phone use (Staff)
- [ ] On a phone: login, market billing, stock movement, new order, collecting a payment and packing all fit the screen without sideways scrolling.
- [ ] While typing in a form on a phone, the bottom tabs step aside and the field and Save button stay visible.

## Backup and recovery (Parth)
- [ ] A backup runs on schedule and the file appears in the backup folder.
- [ ] A backup restored into a new database opens in the app with the same data.

## Website (TASK-17)
- [ ] Home shows our products and categories
- [ ] Category, price, pack and in-stock filters, sorting and search work on phone and computer
- [ ] A product shows the right sizes, prices, stock and best-before date
- [ ] A sold-out product cannot be added; the bag stops at what is in stock
- [ ] Checkout refuses a wrong mobile number, pincode or missing address, and says what to fix
- [ ] An order appears in OPS as WEBSITE with the right prices and the address in its notes
- [ ] The same mobile number does not create a second customer
- [ ] A failed payment leaves the order unpaid and can be tried again
- [ ] Track my order shows the order only with the right mobile number and order number
- [ ] After packing in OPS the order shows Packed and the stock is right
- [ ] The words, policies, contact details, delivery rule and photos are ours (no square brackets left)

## TASK-19 (logo, website sketch, market screens)
- [ ] The official logo shows on the OPS login, sidebar and phone bar, the website header and footer, checkout, the app icons, the print sheets and the invoice PDF (printed in black and white too).
- [ ] Website header: logo in the middle; search on the left; wishlist, Login and the bag on the right; menu Home · Shop · Our Story · Contact. Phones: search on its own row; bottom tabs Home · Shop · Our Story · Contact.
- [ ] Reviews (left edge), Instagram and Facebook (bottom left) and Chat (bottom right) stay in place while scrolling and never cover the bag bar, the tabs or a sticky button. Not on checkout.
- [ ] Our Story, Contact (with a map link), FAQs, Testimonials, Terms & Conditions, Refund Policy and Shipping & Returns open from the footer.
- [ ] Farmers Market: create a day, add a pre-order, send stock, lock, sell on Market billing in OPS, record a gift and a damage, return the rest, close: the day-close adds up.
- [ ] OPS menu → View website.

## TASK-21 (website content, sale price, Excel)
- [ ] The website shows nothing about the farmers market (Home, Contact, FAQs, footer, Our Story); there is no staff sign-in or billing on it, and an old `/staff` link opens the OPS sign-in.
- [ ] Our Story shows the brand story and Meet the founder (photo, name, role, bio, quote); "Meet the founder →" on Home and in the footer goes there.
- [ ] The footer's Contact us opens email, phone and address with Copy, and Write, Call and Map links; Esc closes it; on a phone it slides up from the bottom.
- [ ] The founder text, photo, story and contact details are ours (no square brackets left).
- [ ] Market sales keep their price: change a product's price after a market sale; Sales by Product, Customer History and the Daily Business Summary still show the old value for that sale, and a new sale uses the new price.
- [ ] Every report and list has **Download Excel (.xlsx)** (main) and **CSV**; the Excel file opens with the same rows, numbers as numbers, dates as dd-mm-yyyy and a frozen header.
- [ ] **Excel imports**: for Products, Opening stock, Customers and Pre-orders: download the template (drop-down lists, grey example row, "How to fill" sheet), fill it, **Check file** shows New / Updated / No change / Problems with every problem by row and column, **Download problems (.xlsx)** works, **Import** saves only the good rows, and uploading the same file again adds nothing.
- [ ] Staff see only the Customers and Pre-orders imports; Products and Opening stock are Owner only.

## TASK-23 (Settings → Website)
- [ ] Owner: **Settings → Website** shows nine cards (Brand and contact, Social and review links, Top band, Our Story, Founders, Gallery, Reviews, FAQs, Policies). Staff do not see Settings at all.
- [ ] Each card has its own **Save**, shows "Saved", marks "Unsaved changes" while edited, warns before leaving the page with unsaved changes, and **View on website ↗** opens the matching page.
- [ ] A wrong email, a WhatsApp number with letters or a map link without `https://` shows a plain message and is not saved.
- [ ] A handle like `@bhininaturals` becomes an Instagram link (the card shows where it opens); an empty link hides that button on the website (dock, footer, Contact).
- [ ] Top band: add, edit, hide, delete and reorder messages (80 characters each, 1 to 8), change the speed; the preview in OPS moves; within a minute the website band shows the same. It stops when the mouse is on it, when you tab to its button, and with the pause button.
- [ ] With Windows "Animation effects" off (or iPhone "Reduce Motion"), the band shows one message at a time, changing every 4 seconds.
- [ ] Our Story: title, intro, story and "how we make" text with **bold**, *italic*, a link and paragraphs; the preview matches the website.
- [ ] Founders: add up to 6 people with photo, bio (word count shown), quote; reorder; hide one. One visible person → "Meet the founder"; more → "Meet the founders" side by side (stacked on a phone); your own heading wins.
- [ ] Gallery: upload a JPG, PNG and WebP (a 6 MB file or an SVG is refused with a clear message); alt text is required; reorder; delete asks first. Pictures show on Our Story and, when switched on, as "From our workshop" on Home.
- [ ] Reviews: add one by hand (stars, product, date, source), import several with the Excel template (Check file first, then Import), export to Excel. The average and count use visible reviews only; at most 6 can be featured on Home.
- [ ] Website: "What customers say" on Home, the **Reviews** tab opens the panel (Esc closes; a bottom sheet on a phone), a product's page shows its own reviews and average, "Write a review on Google ↗" opens Google.
- [ ] FAQs and the four policies (with "Last updated") change on the website after saving.
- [ ] Typing "market" or "stall" anywhere shows "Check the wording"; the save still works (D101).
- [ ] Activity log: Record type **Website** lists every change as "Updated Website", with the area (for example Website → Top band).
- [ ] Real content in place (no square brackets): contact, social links, story, founders with photos, first reviews (with the customers' OK), gallery photos.
