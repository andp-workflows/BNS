# Tasks a person must finish without help, and the taps allowed

Each row is one automatic test in `apps/shop/e2e/ux.e2e.mjs`. It does the task on the real screens, counts taps and
fails above the budget. A tap = one press, or one press to start typing in a field. A drop-down counts as two (open,
choose), choosing a file as two. Staff tasks run on a phone (390 px wide).

| Test | Task | Who | Budget | Used | How |
|---|---|---|---|---|---|
| UX1 | Create a WhatsApp order, confirm it, send the invoice | Owner | 8 | 7 | Customer, product, **Save and confirm**, **Create invoice**, **Send invoice (PDF)** |
| UX2 | Record "payment not received yet" (UPI) | Owner | 4 | 3 | **Record payment**, **Not received yet (Pending)**, **Save as not received** |
| UX3 | Mark it received | Owner | 3 | 2 | **Mark received**, **Save payment** |
| UX4 | Add shipping (after the invoice went out) | Owner | 3 | 3 | **Add shipping**, type, **Save shipping**, **Update the invoice** |
| UX5 | Pack 3 kg into 25 g and 50 g | Owner | 8 | 7 | **Pack into packets**, size, number, **Pack another size**, size, number, **Pack** |
| UX6 | Plan the 2 Jan market with 2 cars and 3 pickup points | Owner | 15 | 12 | One form, then **Copy from last market day** |
| UX7 | Import her Google Form | Owner | 5 | 5 | **Import from Google Form**, file, **Import 19 pre-orders**, **See the pre-orders** |
| UX8 | Fix one customer's pre-order | Owner | 5 | 4 | Find, **Change**, − , **Save changes** |
| UX9 | Hand over a pre-order and take UPI | Staff, phone | 5 | 5 | Find, name, **Handed over**, **UPI**, **Payment received** |
| UX10 | Walk-in sale (cash) | Staff, phone | 3 | 3 | Product, **Charge**, **Cash** |
| UX11 | Close the day for Car 1 | Staff, phone | 6 | 2 | **Close day**, **Close Car 1** (the expected numbers are filled in) |

Two things the counts leave out: the first time a new shape of Google Form is imported, its columns are matched once
and then remembered; and a phone asks once per market day which pickup point it is at.
The number of packets and the shipping amount are typed without an extra tap where the field is already open.

## Checked on every screen of these tasks
- At most one main (gold) button.
- Every error has a button or link to the way on.
- Not one of these words: allocation, venue, LOCKED, DRAFT, event. For Staff also not: SKU.
- Everything you tap is at least 44 px high. For Staff no text under 16 px (the menu at the bottom of the phone is left out).
- axe finds no accessibility problem, and nothing scrolls sideways.

## No dead ends (tests NDE1 to NDE5)
Every refusal and empty state in Orders, Invoices, Payments, Batches and Farmers Market is opened, including every step
of an empty market day, selling before the start and after the end. A message without a button or link fails the test.

## Added in TASK-28 (`apps/shop/e2e/ux28.e2e.mjs`)
| Test | Task | Who | Budget | Used | How |
|---|---|---|---|---|---|
| UX12 | Find a product in the carousel and put it in the bag, on a phone | Customer | 3 | 3 | swipe, swipe, **Add to bag** |
| UX13 | Stop the green band | Customer | 1 | 1 | the pause button |
| UX14 | Read every message of the band with reduced motion | Customer | 0 | 0 | they change by themselves |

Since TASK-29 nothing is chosen beforehand in **Record payment** (D132), so UX2 uses 4 of 4: the extra tap is **UPI**.
