# Words on the screen

Left: what Amrita and her staff say. Middle: the word the staff system uses, everywhere. Right: words we don't show.

| She says | The screen says | Not shown |
|---|---|---|
| WhatsApp order, order | **Order**: what the customer asked for | sales order |
| Bill | **Invoice**: the bill you send them | |
| Pakka karna, final | **Save and confirm** | status PENDING / CONFIRMED |
| Courier, delivery charge | **Shipping** | freight |
| Paise nahin aaye, pending | **Not received yet (Pending)** | UNPAID, PENDING |
| Paisa aa gaya | **Mark received**, **Received** | settle, reconcile |
| Old customers who pay after the parcel | **Pays after delivery** | credit customer |
| Money to come | **Dues** | receivables |
| Market, Saturday market | **Farmers Market**, "Sat 2 Jan market" | event, market event |
| Route, gaadi | **Car 1**, **Car 2** | route, allocation |
| Stop, society | **Pickup point** | venue, location |
| Form list | **Products for this market** | assortment |
| Form orders | **Pre-orders** | reservations |
| Khatam | **Sold out** | out of stock |
| Order crate | **Order crate**: what was ordered | |
| Extra crate | **Extra stock**: to sell to walk-ins | unallocated stock |
| Before the market | **Planning** | DRAFT |
| At the market | **Market is on**, **Start market** | LOCKED, lock |
| After the market | **Closed**, **Close day** | CLOSED, reconcile |
| Person at the stall | **Walk-in sale** | counter sale |
| Wapas aaya | **Came back** | return, unsold stock |
| Tally nahin hua | **Difference** | unaccounted, variance |
| 3 kg banaya | **Bulk batch** | formulation lot |
| Packets banana | **Pack into packets** | packing run |
| 25 gram wala | **Size** and **Weight or volume of one packet** | variant |
| AN | **Product code (SKU)**, the same for every batch | |
| AN2-26 | **Batch code** (short name + batch number - year) | stock lot ID |

Rules for a new screen: short English sentences; the button says what it does; a refusal says what to do next and has
the button for it. The words in the right column are checked by `apps/shop/e2e/ux.e2e.mjs`.
