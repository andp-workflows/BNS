# Client walkthrough, 17 minutes

Rehearsed on the local demo with made-up data: `apps/shop/e2e/rehearsal27.mjs`, 8 of 8 steps. Pictures: `walkthrough/`; the website: `../TASK-28/walkthrough/`.
The dates below are from 27 December 2026; the demo always makes the market for the next Saturday.

**Before you start** (3 minutes)
1. `node scripts/demo/cli.mjs reset`, then `node scripts/demo/cli.mjs start`. Addresses and the two logins are printed there and in `docs/DEMO.md`.
2. Window 1: staff system as **Owner**. Window 2 (private window, narrow like a phone): **Staff**.
3. Have `docs/samples/preorder-google-form-later.csv` ready. It is her form's file two days later: the same 20 answers and 2 new ones.

## Start: the website (2 minutes, before minute 0)

| Do | Say | Picture |
|---|---|---|
| Open the website. Let the green band run; move the mouse on it | "The band is dark green and moves, as you asked. It stops when you point at it." | 00-website-home-1440 |
| Scroll to **Our products**, wait for one slide, then **Add to bag** | "Your products move by themselves, live from stock. Swipe on the phone. Your photos go in here as soon as you send them." | 00-website-carousel-390 |
| Scroll on to **What customers say** | "Your real reviews go here. There is nothing about the farmers market: is that the part you didn't want?" | landing/home-1440 |

## Part 1: the Saturday market (10 minutes)

| Min | Do | Say | Picture |
|---|---|---|---|
| 0 | **Farmers Market** → **Sat 2 Jan** | "Each market day is one card. Inside, six steps from left to right." | 01 |
| 1 | **Plan** | "Two cars, four pickup points, who goes where. This is the product list. Next time you copy it from the last market. **Download for Google Form** gives you the list for your form." | 02 |
| 2 | **Pre-orders** → **Import from Google Form** → choose the file | "19 are already here, 2 are new. One asked for 40 loofahs and there are 20, so nothing is kept for that one: you call the customer." | 03 |
| 3 | **Import 2 pre-orders** → **See the pre-orders** → scroll down | "**Your Google Form**: Rose lip balm is sold out, take it off the form. Coconut Delight: 1 left. Ten in stock means ten, across all markets and the website." | 04 |
| 4 | Find **Vani** → **Change** → Indigo **+** → **Save changes** | "She sent a WhatsApp and wants one more. Ten seconds." | 05 |
| 5 | **Check & share** | "This Excel goes to your WhatsApp group to check. This is the packing list per car." | 06 |
| 6 | **Load cars** → Car 1: add extra stock → **Load Car 1**; **Load Car 2**; **Start market** | "The order crate is filled from the pre-orders. Extra stock is what you sell to people who walk in." | 07 |
| 7 | Phone: **Market** → Sat 2 Jan → **Aundh** | "The phone asks once where you are." | 08, 09 |
| 7 | **Sample Esha** → **Handed over** → **UPI**; then **Payment received** | "Until you see the money it says UPI pending." | 10, 11 |
| 8 | **Change** → **Baner**; **Sample Bhavna** → **Handed over** → **Cash**; **Walk-in sale** → tap a product → **Charge** → **Cash** | "Three taps for a walk-in. They can't buy what is kept for somebody." | 12, 13 |
| 9 | Phone: **Close day** → **Close Car 1** | "The number that should come back is already there. If yours is different you write why. This is the step that failed on the call." | 14, 15 |
| 10 | Owner: **Close day** → **Close Car 2** → **Close the whole day** → **Download day report (Excel)** | "Opening stock, sent, sold, gifts, came back, difference, money. Per car, per pickup point and together." | 16 |

To show a difference: before **Close Car 1**, lower one count by 1. It asks for a note, and the report shows 1 under Difference.

## Part 2: a WhatsApp order (5 minutes)

| Min | Do | Say | Picture |
|---|---|---|---|
| 11 | **Orders**: customer **Synthetic Kiran**, Haldi Chandan, **Shipping charge** 60, **Save and confirm** | "An order is what they asked for. The shipping is in the total from the start." | 17 |
| 12 | **Create invoice** → **Send invoice (PDF)** | "No payment is needed first. This customer pays after delivery; it says so." | 18 |
| 13 | **Record payment** → **Not received yet (Pending)** → **Save as not received** | "UPI is chosen already. It stays in Dues." | 19, 20 |
| 14 | **Mark received** → **Save payment** | "The money has come. Paid, and the line at the top moves on." | 21 |

**Afterwards:** `node scripts/demo/cli.mjs stop`, `reset`, `start` puts everything back.

## Ask at the end
1. Which batch leaves first when a car is loaded: the one that expires soonest (as now)?
2. Are 5 left the right moment for "Running low"?
3. Should Staff close their car themselves, or only you?
4. Hindi or Marathi words on the phone?
