## Introduction and links
<!-- start -->
Bhini Naturals has two parts that share one stock:

- **The staff system** (called OPS): orders, invoices, payments, customers, products, batches, raw materials, stock, farmers markets, packing and reports. Only you and your staff can sign in.
- **The website**: what customers see. They look at products, put them in the bag and order.

With 10 packets in stock, 10 is the most anyone can order, on the website, at a market or on WhatsApp.

| What | Address |
|---|---|
| Staff system, for trying out | Guru gives you the address. After go-live: the address Parth chooses |
| Website, for trying out | From the staff system: `View website` in the menu |

How to read this book: words in **bold** are exactly on the screen. Steps have numbers. Pictures show made-up people and products.

There are two kinds of users. The **Owner** sees everything. **Staff** see everything they need for the day; sections and buttons that only the Owner has are marked *Owner*.

## Getting started
<!-- start -->
### Sign in
1. Open the address in Chrome or Safari, on a computer or a phone.
2. Type your **Email** and **Password**.
3. Click **Sign in**.

![Sign in](login)

A wrong password is refused with a message. After ten tries in one minute, wait a minute. If you forgot it, the Owner makes a new one (see Users & Roles).

### The menu on a computer
The menu on the left has four groups:

- **Sell**: **Dashboard**, **Orders**, **Customers**, **Farmers Market**, **Payments**
- **Make**: **Products**, **Batches**, **Raw Materials**, **Stock**, **Stock Movements**, **Excel imports**
- **Ship**: **Packaging**, **Dispatch**, **Invoices**
- **Owner**: **Reports**, **Activity**, **Users & Roles**, **Settings** (*Owner*)

Your name and **Logout** are at the bottom. On a tablet the menu is a narrow strip; **Pin full sidebar** opens it.

### The menu on a phone
Four buttons are at the bottom, and **More** opens the rest, with **Logout**.

- Staff: **Home**, **Market**, **Packing**, **Stock**
- Owner: **Dashboard**, **Orders**, **Market**, **Dues**

![Staff phone: Home, and More](phone-home,phone-more)

### Good to know everywhere
- The gold button is the next thing to do.
- A message starting with "Error:" says what is wrong and what to do.
- Lists show the newest first. On a phone every row is a card.
- Dates are day-month-year.

## Dashboard
<!-- dashboard -->
The first page after signing in. It shows what needs you today.

![Dashboard (Owner)](dashboard)

1. Look at the jobs at the top. Click one to go there.
2. Look at the dues: who still has to pay.
3. Look at the stock: what is expired, what expires soon.
4. Look at the markets: the last one and the next one.

Staff see their own work of the day, without money totals.

## Orders
<!-- orders -->
**Order** = what the customer asked for. **Invoice** = the bill you send them.

### A new order (WhatsApp, phone, in person)
1. Click **Orders**.
2. Under **Customer**, choose the customer. Not in the list? **New customer? Add them first**.
3. Choose the **Product** and type the **Quantity**. For one more product: **+ Add Item**.
4. Type the **Shipping charge (₹)**, if there is one.
5. Click **Save and confirm**.

![New order](order-new)

Is the customer still thinking? **Save as draft**. Later, open the order and click **Confirm order**.

### The order page
The order opens on its own page. The steps at the top show how far it is: **Confirmed**, **Invoiced**, **Paid**, **Packed / Dispatched**. The gold button is always the next step.

![A confirmed order: the next step is the invoice](order-confirmed)

### Invoice
1. Click **Create invoice**. No payment is needed first.
2. Click **Send invoice (PDF)**. On a phone, choose WhatsApp. On a computer the PDF is saved in Downloads; attach it in WhatsApp Web.

![Invoice made](order-invoiced)

### Shipping, also later
1. On the order, click **Add shipping**.
2. Type the amount and click **Save shipping**.
3. Is the invoice already out? The page asks. Click **Update the invoice** and send it again. The invoice number stays the same.

![The invoice is already out](order-update-invoice)

### Payment
1. Click **Record payment**.
2. The money is here: **Received**. Choose how: **UPI**, **Bank transfer** or one of the others. Click **Save payment**.
3. The money will come: **Not received yet (Pending)**. Choose how you expect it. Click **Save as not received**. It stays in Dues.

![Not received yet, expected by UPI](order-not-received)

When it arrives:
1. Click **Mark received**.
2. Check the amount, then **Save payment**. The order says **Paid in full**.

Only a part came? Change **Amount received**. The rest stays due.

### Pack and dispatch
1. Click **Pack**. For each product choose the batch and the number, then **Save as packed**. The stock goes down now.
2. Click **Dispatch** when the parcel leaves.
3. Click **Mark delivered** when it has arrived.

![Packing on the order page](order-pack)

### Cancel an order
1. At the bottom, click **Cancel order…**.
2. Click **Cancel the order**, or **Keep the order**.

Before packing, anyone can do this. After packing only the Owner can, and the packets go back in stock.

### Find an order
Under **Order List**, choose a **Source**, a **Status filter** or dates, then **Apply**. Pre-orders for a market have their own list: **Market pre-orders →**.

## Invoices
<!-- invoices -->
Every invoice, the newest first.

![Invoices](invoices)

- **PDF** in a row downloads the invoice. **View** shows the details.
- To make one from here: under **Create Invoice** choose the order, then the button.
- Orders under **Not ready yet** say what is missing, with a link.
- One order has one invoice. Farmers market sales have no invoice.
- Your address, phone and GSTIN on the invoice come from Settings. Empty lines are left out.

## Payments & Dues
<!-- payments -->
### Who still has to pay
1. Click **Payments**, then **Dues** (on a phone: the button **Dues** at the bottom).
2. Every open amount is there: orders, website orders and market sales, by customer.
3. The money came: click **Mark received**, check the amount, choose how it was paid, **Save**.
4. **History** shows every change of that amount.

![Dues](dues)

"Expected by UPI" means: somebody said it is coming, but it is not here yet. Customers who always pay after the parcel arrives have their own group, **Pays after delivery**.

### All payments
**Payment History** lists what was received. **Correct** repairs a mistake. Only the Owner can lower an amount.

![Payments](payments)

## Customers
<!-- customers -->
1. Click **Customers**. Type a name or number in **Search customers**.
2. New: **Add customer**, type **Customer name** and **Phone**, then save.
3. Does this customer pay after the parcel arrives? Tick **Pays after delivery**. Their orders and Dues say so.

![Add a customer](customer-new)

If the number is already there, the page says **Customer already exists** and shows who it is.

Click a name to see their orders, market sales and dues.

![One customer](customer-one)

## Products
<!-- products -->
Every packet size is its own product. Use the **same name** for all sizes, for example Hair Oil 45 g and Hair Oil 90 g. On the website they become one product with a choice of size.

### Add a product (*Owner*)
1. Click **Products**, then **Add product**.
2. Type the product code (SKU). It stays the same for every batch, for example AN.
3. Type the name, the size name if there is one, and the category.
4. Type the **weight or volume of one packet** and its unit. Without it, a batch cannot be packed into this size.
5. Type the selling price and save.

![Add a product](product-new)

A product shows on the website when it is **Active**, **Approved**, switched on for the website and has a price.

To change one: **Edit** in its row. Many at once: **Import from Excel**.

## Batches & Packing
<!-- batches -->
### Write down what was made
1. Click **Batches**, then **New bulk batch**.
2. Choose the product. A batch code such as IN4-26 is suggested; type your own if you like.
3. Type the quantity and the unit, and both dates.
4. Click **Create bulk batch**.

![New bulk batch](batch-new)

### Pack it into packets
1. In the row of the batch, click **Pack into packets**.
2. Choose the **Size** and type **How many packets**.
3. Two sizes? **Pack another size**.
4. Read the line below: how much is used and how much is left.
5. Click **Pack**.

![Two sizes from 3 kg](batch-pack)

The page says what was added to stock, with batch and expiry date. **View in Stock** shows the packets. What is left can be packed later.

![Packed](batch-packed)

- Packing more than there is, is refused. The message says how much is left.
- The size is not in the list: **Add packet size** (*Owner*). Type the weight and the price, then **Save packet size**.
- Something was spilled or spoiled: **Record wastage** (*Owner*).

## Raw Materials
<!-- raw -->
What arrives, what batches used, and what is on hand. No costs.

### Something arrived
1. Click **Raw Materials**, then **Receive**.
2. Choose the **Material**. Not there? **+ New material**.
3. Type the **Quantity**, choose the **Unit**, check **Date received**.
4. Click **Save arrival**.

![Receive raw material](raw-receive)

### What a batch used
On the page of the batch, under Raw materials, type the material and the quantity and add it. The number under **On hand** goes down.

### Good to know
- A mistake: write down the difference with a minus sign and a note, for example -5 and "typed 25, 20 arrived".
- Already on the shelf: **Receive** it once, with the note "opening stock".
- **Download Excel** gives the list of arrivals. **Import from Excel** adds many.

## Stock & Stock Movements
<!-- stock -->
### Stock
1. Click **Stock**. Every batch has its own row: product, batch, expiry date and how many are there now.
2. **Search stock** finds a product or a batch.
3. **Show first**: **Latest** or **Expiring soonest**. With the **Expiry filter** you see what expires soon.

![Stock](stock)

### Stock Movements
For everything outside orders and markets: damage, gift, sample, a correction.
1. Click **Stock Movements**.
2. Choose the **Batch** and the **Movement Type**, type the **Quantity** and a **Note**.
3. Save. Every movement stays in **Movement History**, with who did it.

![Stock Movements](stock-movements)

## Farmers Market
<!-- market -->
One market day, six steps: **Plan**, **Pre-orders**, **Check & share**, **Load cars**, **Sell**, **Close day**. They are at the top of the market day. Staff see the last three.

![Market days](market-list)

### Step 1: Plan (*Owner*)
1. **Farmers Market** → **Plan a market day**.
2. Choose the **Market date** and how many cars.
3. Type each pickup point and its time, and choose its car. One more: **+ Another pickup point**.
4. Click **Save market day**.
5. Take the products of last time with **Copy from last market day**, or search and tap to add.
6. Type a limit for a product if you want to take fewer orders than you have.
7. **Download for Google Form**: the list to paste into your form.

![The products of this market](market-plan)

### Step 2: Pre-orders (*Owner*)
1. In Google Forms: Responses → three dots → Download responses. You get a .csv file.
2. Here: **Import from Google Form** and choose that file.
3. The first time only: say which column is what. The system remembers it.
4. Read what is new, what is already here, and what needs you. Nothing is saved yet.
5. Click the gold button **Import 2 pre-orders** (the number is yours).
6. **See the pre-orders**.

![Before anything is saved](market-import)

Import again on any day. Only new answers are added.

**Running low:** below the list, **Your Google Form** says which products are nearly gone or **Sold out**, so you can take them off the form.

![What to take off the form](market-low)

- An order by phone: **Add pre-order**.
- A correction: type the name, then **Change**, correct it, **Save changes**.
- A cancellation: **Change**, then **Cancel order…**.

![Correct one pre-order](market-change)

### Step 3: Check & share (*Owner*, Friday)
1. **Download verification list (Excel)** and send it to your group. Everyone checks their order.
2. **Packing list per car**: print it, and pack the order crates.

![Check & share](market-check)

### Step 4: Load cars
1. The order crate of each car is filled in from the pre-orders.
2. Choose what goes along as extra stock for people without a pre-order.
3. Click **Load Car 1**, then **Load Car 2**.
4. Click **Start market**.

![Load cars](market-load)

*Owner*: **Print market kit (PDF)** gives paper sheets for a day without internet. See "A market on paper" below.

### Step 5: Sell (on the phone)
1. Tap **Market**, then the market of today.
2. Tap the pickup point where you are. When you drive on: **Change**.

![Today's market, and where you are](phone-markets,phone-where)

**Somebody with a pre-order**
1. Tap their name. The list can be searched.
2. Check the items with them, then **Handed over**.
3. Tap how they pay: **Cash**, **UPI**, **Card** or **Pay later**.

![Tap the name, check the items, choose how they pay](phone-handover,phone-items,phone-pay)

**UPI:** the amount stays open until you see the money on your phone. Then tap **Payment received**.

![UPI, not here yet](phone-upi)

They want something else? **Change this order**.

**Somebody without a pre-order**
1. Tap **Walk-in sale**.
2. Tap the products. Each one says how many are left in your car.
3. Tap **Charge**, then how they pay.
4. **Next customer →**.

![Walk-in sale](phone-walkin,phone-charge,phone-saved)

**A gift, a sample, something broken:** tap **Gift, sample, damage**, choose the product and how many, and write for whom or why. **Save**.

### Step 6: Close day
1. On the phone tap **Close day**.
2. Count what came back. The number that should be there is filled in. Yours is different? Change it and write what happened.
3. Pre-orders nobody collected: **Put the products back in stock**, or move them to the next market.
4. Tap **Close Car 1**.

![Count, then close your car](phone-close,phone-close-end)

*Owner*, when every car is closed:
1. **Close the whole day**.
2. **Download day report (Excel)**: taken along, sold, gifts, came back, difference and money, per car and together.

![The day report](market-report)

### A market on paper (*Owner*)
For a day without the system or without internet.
1. Before: load the cars and **Start market**. In **Load cars**: **Print market kit (PDF)**. Print it twice.
2. At the market: write on the sheets.
3. Afterwards: **Close day** → the car → **Enter results from the sheet**.
4. Copy the sheet from top to bottom: each pre-order, what was sold and what came back, the walk-in money.
5. Compare the total with your money sheet. Then **Save the sheet and close Car 2** (your car's name).

![Enter the sheet](market-paper)

Nothing is saved before the last button. Walk-in money that is missing is saved as **Pay later** and shows in Dues.

## Packaging
<!-- packaging -->
All orders that are packed or have to be. The order page has the same step.
1. Click **Packaging** (phone: **Packing**).
2. Choose the order and click **Create Packaging**. Is it already in the list? **View**.
3. Click **Mark packed**.
4. For each product choose the batch you really took, and how many. Two batches: **+ another batch**.
5. Click **Save as packed**. It works only when the numbers match the order.

![Packaging](packaging)

## Dispatch
<!-- dispatch -->
Parcels that have to leave, have left or arrived.
1. Click **Dispatch**.
2. **+ Create Dispatch**, choose the order. Or **View / Update** in its row.
3. Under **Update Status** choose how far it is, write courier and tracking number in the note, and save.

![Dispatch](dispatch)

A website order can leave only when it is paid.

## Reports & Excel
<!-- reports -->
*Owner*
1. Click **Reports**.
2. **View** opens a report on the screen. Choose the dates.
3. **Download Excel (.xlsx)** saves it. **CSV** is the same for other programs.
4. **Print** prints the Daily Business Summary.

![Reports](reports)

For one page about any day: Daily Business Summary.

## Excel imports
<!-- imports -->
For many rows at once: products and opening stock (*Owner*), customers, pre-orders, raw materials.
1. Click **Excel imports** and choose what you bring.
2. **Download template**: a file with the right columns and an explanation.
3. Fill it in, from row 3. Row 2 is an example.
4. Choose your file, then **Check file**. Nothing is saved yet.
5. Read **New**, **Updated**, **No change** and **Problems**. A problem says the row and what is wrong.
6. Click the import button. Rows with a problem are left out. Correct them and choose the same file again: what is already there stays as it is.

![Checked, nothing saved yet](imports-check)

Your full product list: use the file product-master.xlsx from Guru. It has more columns than the system uses today; the page says which ones it leaves out.

## Activity
<!-- activity -->
*Owner*. Who did what, and when.
1. Click **Activity**.
2. Choose a person or a kind of record.
3. **Changes** says what it was before and what it is now.

![Activity](activity)

**Employee summary →** counts the work of each person between two dates.

## Users & Roles
<!-- users -->
*Owner*
1. Click **Users & Roles**.
2. New: **Full name**, **Email**, **Temporary password**, then **Create Staff**. Tell the person the password yourself.
3. Forgot the password: **Reset password** in their row, type a new one, **Save new password**. The old one stops working.
4. Somebody leaves: switch them off in their row. They are signed out at once.

![Users & Roles](users)

## Settings
<!-- settings -->
*Owner*
1. Click **Settings**.
2. Under **Business details (printed on invoices)** type name, address, phone, email and GSTIN. Empty lines are left off the invoice.
3. **Low stock: a batch at or below** decides when the dashboard warns you.
4. Save.

![Settings](settings)

## The website
<!-- website -->
What customers see. It takes products, prices and stock from the staff system by itself.

![Home on a phone, a product, checkout](site-home-390,site-product-390,site-checkout-390)

- **The green band** below the menu: messages that move. Pointing at it, or the pause button at its end, stops it.
- **Our products**: cards that move by themselves. On a phone, swipe. On a computer there are arrows, dots and a pause button. **View** opens the product, **Add to bag** puts one in the bag.
- **You may also like**: the same row below every product.
- Few left: the card says how many. Nothing left: **Sold out**, and it cannot be ordered.
- **What customers say**: the reviews you chose; **Read all reviews** opens the rest.

![Our products on a computer](site-carousel-1280)

### How a customer orders
1. Choose a size, **Add to bag**.
2. **Checkout**: mobile number, name, address and pincode. No account is needed.
3. Choose how to pay. Nothing is chosen for them.
4. They get an order number. With it and their mobile number they can look up the order.

### New photos and words
You change them yourself: see **Managing your website**, the next chapter.

## Managing your website
<!-- web,products,site -->
For the Owner. **Settings** → **Website** holds every text and picture of the website. The words at the top jump to each card.

1. Change the words or pictures in one card.
2. Press the **Save** of that card. Until then it says **Unsaved changes**. **Undo changes** brings the old words back.
3. Wait a minute. **View on website** opens the page.

![Settings, Website: the first card](web-brand)

An empty box shows an example of what to type. Leave it empty and the website hides that item. Your customers never read about the farmers market here: if you type such a word, the card warns you.

### Where do I change it?
| On the website | Card |
|---|---|
| Name, tagline, email, phone, WhatsApp, address, map | **1. Brand and contact** |
| Instagram, Facebook, Google reviews | **2. Social and review links** |
| The green moving messages | **3. Top band (scrolling messages)** |
| The headline, its pictures, buttons and boxes | **4. Hero (the top of Home)** |
| The row of products that moves | **5. Moving products on Home** |
| The photos of a product | **6. Product photos** |
| The titles of the parts of Home | **7. Titles on Home** |
| Your story and its pictures | **8. Our Story** |
| The people: title, bio, photos, quote | **9. Founders** |
| Pictures of your work | **10. Gallery** |
| What customers say | **11. Reviews** |
| Questions and answers | **12. Questions and answers (FAQs)** |
| The four small boxes, the last line of every page | **13. Trust boxes and footer** |
| Shipping, refund, privacy, terms | **14. Policies** |
| What Google and WhatsApp show | **15. Google and sharing** |
| Price, description, ingredients, how to use | **Products**, then **Edit** |

### Contact and links
Type the WhatsApp number with 91 in front and no spaces. For Instagram and Facebook your name is enough: the card makes the link.

![Social and review links](web-social)

### The green band
One to eight short messages. The arrows change the order, the eye hides one. Choose **Slow**, **Normal** or **Fast**.

![Top band](web-band)

### The top of Home
Headline, text, two buttons and up to five pictures that fade one into the next. Say in words what each picture shows. The preview changes while you type.

![Hero](web-hero)

### The moving products
Let the website choose, show the newest, or pick them yourself.

![Moving products](web-carousel)

### Photos of a product
1. In **6. Product photos**, choose the **Product**.
2. Type **What the photo shows**, then **Add a photo**. JPG, PNG or WebP, up to 5 MB.
3. The first photo is the main one. Another one is better? **Make this the main photo**.

You find the same photos in **Products**, **Edit**.

![Product photos](web-photos)

### Titles on Home
![Titles on Home](web-headings)

### Your story and the people
An empty line starts a new paragraph. Two stars on each side make words bold. **Add a person** or **Edit** one: photo, name, **Role**, **Bio** and a quote. Up to six people.

![Our Story](web-story)

![Founders](web-founders)

### Pictures and reviews
Every picture needs a few words that say what it shows. Add a review only when the customer agreed. The star shows it on Home. Many at once: use the Excel template in the card.

![Gallery](web-gallery)

![Reviews](web-reviews)

### Questions, boxes and policies
![Questions and answers](web-faqs)

![Trust boxes and footer](web-footer)

![Policies](web-policies)

### Google and sharing
The title and two sentences Google shows, and the picture people see when they share your website.

![Google and sharing](web-seo)

## Everyday workflows
<!-- market,orders,batches -->
### A market week
| When | Who | What |
|---|---|---|
| Monday | Owner | **Plan a market day** → **Copy from last market day** → **Download for Google Form**. Share your form. |
| Tuesday to Thursday | Owner | **Import from Google Form** once a day. Take off the form what **Your Google Form** says is nearly gone. |
| Friday | Owner | Last import. **Download verification list (Excel)** to the group. Print **Packing list per car**. |
| Saturday, early | Staff | **Load cars** → **Load Car 1** → **Start market**. |
| At the pickup point | Staff | **Handed over**, **Walk-in sale**, **Payment received**. |
| When you are back | Staff | **Close day** → **Close Car 1**. |
| Saturday evening | Owner | **Close the whole day** → **Download day report (Excel)**. |

### A WhatsApp order
1. **Orders** → customer, products, shipping → **Save and confirm**.
2. **Create invoice** → **Send invoice (PDF)**.
3. **Record payment** → **Not received yet (Pending)** → **Save as not received**.
4. The money is here: **Mark received** → **Save payment**.
5. **Pack** → **Save as packed** → **Dispatch** → **Mark delivered**.

### A website order
1. It appears in **Orders** by itself, marked **Website**. Name and address are in its notes.
2. Open it. **Confirm order**.
3. If the money is not there yet, talk to the customer, then **Record payment**.
4. **Pack**, then **Dispatch**. It can leave only when it is paid.
5. They will not pay: **Cancel order…**. The packets can be sold again.

### From 3 kg to packets
**Batches** → **New bulk batch** → **Pack into packets** → size and number → **Pack** → **View in Stock**.

## Troubleshooting
<!-- all -->
| What you see | What to do |
|---|---|
| "No connection" | Check the internet and try again. You stay signed in. |
| The password is refused | Type it again slowly. The Owner can make a new one: **Users & Roles** → **Reset password**. |
| "Too many tries" | Wait one minute. |
| An order is under **Not ready yet** in Invoices | Choose it. The page says what is missing and has the link. |
| No packet sizes for a batch | The name, unit or weight does not match a product. Read the reason, or **Add packet size**. |
| "This needs 5 kg, but only 3 kg is left" | Type fewer packets. |
| A product is **Sold out** but there are packets on the shelf | Look in **Stock**. Are they in an older batch, or never packed in the system? Then **Pack into packets** or **Stock Movements**. |
| A product is not on the website | **Products** → **Edit**: it must be active, approved, on the website and have a price. |
| The staff phone says the market has not started | Load the cars, then **Start market**. |
| The count at **Close day** is different | Change the number and write what happened. The car can be closed. |
| A payment was typed wrong | **Payments** → **Correct**. Lowering an amount: only the Owner. |
| A material shows less than zero | More was used than was received. Write down the missing arrival with **Receive**. |
| Something else | Make a photo of the screen and send it to Guru. |
