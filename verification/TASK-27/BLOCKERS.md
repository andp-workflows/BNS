# Blockers for the 2 January market

| # | Blocker | Who acts | Needed by | If nothing happens |
|---|---|---|---|---|
| 1 | **Hosting.** Staging runs on free plans: the API goes to sleep when unused, so the first tap can wait a minute or fail. Not usable at a stall. | Parth | Tue 29 Dec | Staff wait or can't sell |
| 2 | **The staging database expires around 3 Jan.** It was set up for testing. Live use needs a paid production database with backups. | Parth | Tue 29 Dec | Market data could be lost the day after the market |
| 3 | **Review of this branch.** Nothing here is on staging until Parth approves `task/27-client-review`. | Parth | Wed 30 Dec | The market runs on the old flow |
| 4 | **Product master** from Amrita: product codes, sizes, prices. | Amrita | 28–29 Dec | The product list has only sample products |
| 5 | **Opening stock** count: batch, expiry, quantity. Overbooking protection needs true numbers. | Amrita | Wed 30 Dec | Pre-orders are refused, or accepted wrongly |
| 6 | **Her real Google Form file** (one export). The import is built on a made-up sample. | Amrita | As soon as the form has one answer | The first import may need columns matched by hand |
| 7 | **Staff logins and a phone with internet** at each stop. The screens don't work offline. | Amrita, Guru | Thu 31 Dec | Sales go on paper and are typed in later |

**The Google Form on Monday 28 Dec doesn't depend on this branch.** She can float it as usual; answers can be imported later.

**If 1 to 3 aren't settled by 30 Dec:** run 2 Jan on her Excel as before, and enter the day afterwards as a rehearsal.
