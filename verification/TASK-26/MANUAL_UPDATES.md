# Updates for the "Bhini Naturals – System User Manual" (Claude Doc)

Ready to paste, in the manual's own style. The document itself was **not** edited. The same steps are in `docs/USER_GUIDE.md`.

## A. Two places where the manual was wrong

1. **Everyday workflows, C. A direct order.** It says to invoice first and record the payment later. The system needs a payment first. Replace the list with:
   1. Find or add the customer (Customers).
   2. Create the order with products and quantities (Orders).
   3. Open the order and change **Status** to **CONFIRMED**.
   4. Record the payment, in full or in part (Payments).
   5. Create the invoice (Invoices).
   6. Pack it (Packaging), then dispatch and deliver it (Dispatch).
2. **2. Products, "To add a product".** It leaves out Pack weight, and without it a bulk batch cannot be packed into that size. Replace with: "To add a product, click **Add product**, fill in SKU, name, size, category, **Pack weight** (number and unit) and selling price, then click **Create product**. Each packet size is its own product with the **same name**, for example Hair Oil 45 g and Hair Oil 90 g."

## B. Replace section 8. Invoices

An invoice can be created when both are true: **the order is confirmed**, and **a payment is recorded** (part of the amount is enough). The order does not have to be packed first. Business details are optional: without them the invoice is still made, but those lines are left out.

1. Click **Orders**, then **View** on the order. Change **Status** to **CONFIRMED**.
2. In the same place, next to **Invoice:**, click **Record a payment**. Enter the amount, choose the mode, and click **Create Payment**.
3. Go back to the order and click **Create invoice**, or click **Invoices** and choose the order under **Ready to invoice**.
4. Click **Create Invoice**.
5. In **Invoice History**, click **PDF** to download it.

Good to know:
- Orders under **Not ready yet** show what is missing. Choose one to get a link to fix it.
- Choose the mode **PENDING** when nothing has been paid yet. The amount is then 0, and the invoice still waits for a payment.
- Each order has one invoice. Farmers Market stall sales have no invoice; invoices are for orders.
- To print your address, phone and GSTIN: **Settings** → **Business details (printed on invoices)** (Owner).

## C. Replace section 3. Batches (making products)

**First, once: set up the packet sizes** (or add them later on the pack screen, see below)
1. Click **Products**, then **Add product**, once for each size.
2. Use exactly the **same name** for every size, for example "Hair Oil".
3. Fill in **Pack weight** and its unit, for example 45 and g. Keep the product active.

**Record what was made**
1. Click **Batches**, then **New bulk batch**.
2. Type the batch code. In **Formulation (product name)**, choose the product from the list. The line below says which sizes it can be packed into.
3. Enter the quantity, unit, manufacturing date and expiry date, then click **Create bulk batch**.

**Convert the bulk batch into packets**
1. On **Batches**, click the batch code.
2. Under **Pack now**, choose the size and type the number of packets in **Units**.
3. For another size, click **+ Add size**.
4. Check the line "This run uses … Remaining after …", then click **Pack into stock**.
5. The packets are now in **Stock** with the batch's expiry date, ready to sell. What is left stays unpacked and can be packed later.

**A size is missing? (Owner)** On the same screen click **Add packet size**. Enter the weight in one packet and the selling price; the product code is filled in for you. Click **Save packet size**. The new size is chosen for you. It is also added to Products, and it is not on the website until you approve it there.

If you see **No packet sizes are set up for this batch**, read the reason shown. If the product is new, click **Add packet size**. If the batch was recorded under the wrong name, the Owner can choose the right product there and click **Use this product**. Staff ask the Owner.

Packing more than the bulk quantity is refused. **Record wastage** is Owner only.

## D. New section: Raw Materials (put it after Batches)

Raw Materials records what arrives and shows how much is on hand. Owner and staff can both use it. There are no costs or prices in it.

**Record arrived raw materials**
1. Click **Raw Materials** (in the **Make** group; on a phone, tap **More** first).
2. Click **Receive**.
3. Choose the **Material**. If it is not in the list, choose **+ New material** and type its name.
4. Enter the **Quantity** and choose the **Unit** (kg, g, L, ml or pcs).
5. **Date received** is today; change it if it arrived earlier. **Supplier** and **Note** are optional.
6. Click **Save arrival**. The quantity on hand goes up and the arrival appears under **Receipts**.

**Record what a batch used**
1. Click **Batches**, then the batch code. For a stock lot, open its **Batch card**.
2. Under **Raw materials**, type the material, quantity and unit, then click **Add**.
3. The quantity on hand goes down. If the batch used more than is on hand, a message says so, and the entry is still saved.

**Look back and download**
- Under **Receipts**, choose a material or dates, then click **Download Excel**.
- To add many arrivals at once: **Import from Excel** → **Download raw materials template (.xlsx)** → fill it in → choose the file → **Check file** → **Import**.
- To put a material on the list before it arrives, click **Add material**.

**Correct a mistake:** entries are not edited. Record the difference with a minus sign and a note, for example -5 and "typed 25, 20 arrived". This works for arrivals and for what a batch used.

**Starting out:** if you already have material on the shelf, record it once with **Receive** and the note "opening stock".

## E. Names that differ from the screen

The menu table in "Getting started" also needs **Raw Materials** in the Make group, and section 13 (Excel imports) now also has raw materials.

| Section | Manual says | Screen says |
|---|---|---|
| 5. Farmers Market | Lock the day's list | **Lock (start market)** |
| 5. Farmers Market | **UPI QR** | **UPI**, then **Payment received** |
| 6. Orders | click the add button | **Create Order** |
| 7. Packaging | Open a confirmed order, then **Mark packed** | Choose the order → **Create Packaging** → **View** → **Mark packed** → choose batches and quantities → **Save as packed** |
| 8. Invoices | Generate the invoice | **Create Invoice** |

## F. Troubleshooting: add these rows

| What you see | What to do |
|---|---|
| An order under **Not ready yet** in Invoices | Choose it. The screen says whether to confirm it or record a payment, with a link. |
| **No packet sizes are set up for this batch** | The product name, unit or pack weight does not match. Follow the reason on the screen, or click **Add packet size**. |
| A material shows a minus quantity on hand | More was used on batches than was received. Record the missing arrival with **Receive**. |
