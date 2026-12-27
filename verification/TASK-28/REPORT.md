# TASK-28: full audit and finish

**76 items checked on the running build. 61 are done, 14 wait for somebody else, 1 is for later (resellers). Nothing is partial, missing or broken.**

## Fixed in this task
1. Green band: below the menu, above the main picture, 48 px, runs without a jump, with a pause button (`after/home-1440.png`, `after/home-390.png`).
2. "Our products" on the home page: moves by itself, swipe on the phone, Add to bag on the card (`walkthrough/00-website-carousel-390.png`).
3. "You may also like" on every product page, same kind of product first.
4. Customer words on the home page. They are placeholders until the real ones come; none are made up.
5. Her photos: put the file into `apps/shop/public/products/` with the product's name; the next build uses it.
6. Activity: plain words in the filter.

## Font
Merriweather Sans on this branch, on the live website and on `in-progress`. No old font anywhere, so no fix was needed.

## Every item
| | What was asked | Now |
|---|---|---|
| R1 | Difference between order and invoice | ✓ |
| R2 | Shipping on the order and on the invoice | ✓ |
| R3 | "Confirm this order" was not understood | ✓ |
| R4 | Send the bill before payment | ✓ |
| R5 | Pending keeps its amount and UPI, does not count as paid | ✓ |
| R6 | Nobody pays orders by cash: UPI first | ✓ |
| R7 | Pending + amount + shipping, still an invoice | ✓ |
| R8 | Pack 3 kg into small packets | ✓ |
| R9 | Variant size and pack weight confuse | ✓ |
| R10 | Find packed goods in Stock | ✓ |
| R11 | Check batch and expiry after packing | ✓ |
| R12 | Latest first | ✓ |
| R13 | SKU stays, batch number changes | 🔒 Parth |
| R14 | No farmers market on the website | ✓ |
| R15 | One route, several pickup points | ✓ |
| R16 | Google Form import | ✓ |
| R17 | Different products per market | ✓ |
| R18 | 10 in stock is 10 everywhere | ✓ |
| R19 | Two cars at once, order crate and extra crate | ✓ |
| R20 | Send, pre-order, lock, sell: could not follow | ✓ |
| R21 | Close day did not work | ✓ |
| R22 | Low stock: take it off the form | ✓ |
| R23 | Totals, share, corrections, late orders | ✓ |
| R24 | Crates, count what comes back, tally | ✓ |
| R25 | "Entered while the market day is locked" error | ✓ |
| R26 | Day report: opening, sold, left, route, pickup point | ✓ |
| R27 | "Mindless and effortless" | ✓ |
| R28 | Market flow not clear to Amrita yet | ✓ |
| R29a | Images of the products in a carousel | fixed now |
| R29b | You may also like | fixed now |
| R29c | "Scroll down, the reviews we add here" | fixed now |
| R29d | Facebook and Instagram | 🔒 Amrita |
| R29e | Contact and email | 🔒 Amrita |
| R29f | Our story, the founder and the shop | 🔒 Amrita |
| R29g | A little liveliness | fixed now |
| R29h | Dark-green band with scrolling text in the hero area | fixed now |
| R29i | Her pictures Monday or Tuesday | fixed now |
| R30 | Product master, one row per product | 🔒 Amrita |
| R31 | Resellers, own rates | later |
| R32 | Prices per market | 🔒 Amrita |
| R33 | "As I mentioned last time, I don't want this" | ✓ |
| X1 | Phone with +91 refused | ✓ |
| X2 | Total per customer next to the pickup point | ✓ |
| X4 | Few Sundays, many markets | ✓ |
| X5 | Landing page picture by mail | 🔒 Guru sends |
| X6 | Go live soon; staff will test | 🔒 Parth |
| X7 | Few people forget: "I want this, can you add" | ✓ |
| X8 | Her staff have the same system | ✓ |
| X9 | Notes of the meeting | 🔒 Parth/Guru |
| P1 | "I will add an option to add the shipping charges" | ✓ |
| P2 | "Extra taxes and those things will also be" on the invoice | 🔒 Amrita |
| P3 | "Without payment also, to be paid later" | ✓ |
| P4 | "I will make sure pending" | ✓ |
| P5 | "Pending … shipping amount additional … still you can generate an invoice" | ✓ |
| P6 | "I will make sure it is there" (packed goods in Stock) | ✓ |
| P7 | "Click latest first" | ✓ |
| P8 | "It is updated, it will not come there" (market on the website) | ✓ |
| P9 | Several places on one day, one shared quantity | ✓ |
| P10 | Pre-orders and the pickup place in the day report | ✓ |
| P11 | Market in sync with the same stock, hidden from the website | ✓ |
| P12 | Easier screens for untrained staff | ✓ |
| P13 | SKU and batch named apart; talk about it with Guru | ✓ |
| P14 | "I will do my system ready for the testing" | ✓ |
| P15 | Landing page changes and the font | ✓ |
| E1 | Never mark a payment received before it is | ✓ |
| E2 | 25, 50, 100 g; variant and weight; latest first; SKU review together | ✓ |
| E3 | The whole market flow, private and in sync | ✓ |
| E4 | Show the whole workflow, not single screens | ✓ |
| E5 | Landing page: market information, reviews, links, contact, story, products | fixed now |
| T19 | Logo, cart, login, menu, Reviews, Insta, Facebook, Chat, quick links | ✓ |
| T19b | Customer on a gift | 🔒 Parth |
| T21 | Our Story, Contact us, no market, no billing on the website | ✓ |
| T21b | Email sign-up | 🔒 Parth |
| T23 | Owner edits website text, reviews, founders in OPS | 🔒 Parth |
| T26 | Activity filter says "RawMaterialReceipt" | fixed now |
| T26b | 401 line in the browser console after a full reload | 🔒 Parth |

## Waiting for somebody
See `AUDIT_SUMMARY.md`, "Blocked, and who acts".

## How to open it
`docs/DEMO.md`. Branch `task/27-client-review`; the hash is in `verification/TASK-29/REPORT.md` (both tasks were pushed together). Nothing was merged or deployed.
