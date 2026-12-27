# Leftovers

## Fixed now
| Leftover | What it was | Now | Test |
|---|---|---|---|
| Search button on the market screens | It only put the cursor in the box | It closes the phone's keyboard and shows what was found. Empty: it puts you in the box | L1 |
| Website test phone number | 9000000102 was also Sample Bhavna in the demo | Tests use 90000009xx, which no demo data uses | E05–E12 |
| Activity | Field names, codes, ids and program text in "Changes" | Plain words everywhere; ids left out | L2 |
| Status words on phones | Could break in the middle | They don't, at 360, 390 and 1280 | L4 |
| Dates | Five different ways to write a date | dd-mm-yyyy, India's time, on every screen, sheet, PDF and Excel file; never split over two lines | L3, L4, L7, E01, E04 |
| Raw errors | "ThrottlerException", "Internal server error", program field names, "PENDING" | One place turns every answer of the server into plain words with what to do (`apps/web/src/lib/words.ts`) | D-500, D-429, D-offline |
| Dead ends on all screens | Settings and Stock Movements showed "Loading" for ever when the server failed; an empty product list said nothing | All 32 screens for the Owner and 25 for Staff say what happened and what to do | D-*, 10 runs |
| Sign-in | "Wrong password" also when the server was away | It says there is no connection | L6 |
| Payment method chosen beforehand | UPI in Record payment and the website checkout, Cash or UPI in Dues | Nothing is chosen (D132) | O4, UX2, E06 |
| Sold-out tile first | Checked: tiles that can be sold come first | Already right | UX9 |
| Reviews tab on phones | 30 px wide, over prices | 16 px, inside the page margin at 360 and 390 | L7 |
| Codes on screens | "WALK_IN", "LOCKED", "ADJUSTMENT" in lists, reports and printed sheets | Plain words | L3 |
| A busy server | The Owner read "Not permitted" on Users, Reports, Activity, Settings and Excel imports | The page says it could not be loaded, with **Try again** | D-who |
| Users | New password in a browser prompt, no answer when saved, every mistake "Could not…" | A form, a clear answer, and the real reason | L5 |

Not changed: the date box inside a form looks the way the browser is set (D136).

## Left, and who must act
| Who | What |
|---|---|
| Parth | Hosting; review and merge of this branch; product code and batch structure (D125); TASK-23; payment gateway; customer on a gift (D83); email sign-up; the console line (D85) |
| Amrita | Product list and prices; stock count; her Google Form export; photos, story, links, contact details, reviews; GST; staff names |
| Guru | Mail the landing preview; the walkthrough; the phone test (`PHONE_TEST.md`) |
