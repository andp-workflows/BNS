# TASK-30 §6: live check on staging, 27 Dec 2026

| What | Result |
|---|---|
| Health | API UP, database CONNECTED; `STAGING` and `SHOP_DEMO` reach the website build |
| Website at 390 and 1440 (`live-shop30.mjs`) | 11 of 11 |
| - Merriweather Sans on every text, 9 pages, no market words | pass |
| - band: moves all the time, stops on pause; reduced motion: a new message every 4.0 s, never frozen | pass |
| - carousel: moves every 4.5 s; waits for mouse and touch; swipe; Add to bag | pass |
| - Our Story with founders and gallery; Reviews panel | pass |
| - demo order, bag to thank-you page, paid with the demo payment | pass |
| Owner, market day in six steps, order, shipping, invoice, pending payment, 3 kg packing (`live30.mjs`) | 9 of 9 |
| Every Settings → Website card changed, seen on the website within a minute, put back (`controls.e2e.mjs`) | 27 of 27 |
| Staff: no Owner pages in the menu; a running market day shows Load cars, Sell and Close day only; Owner addresses and the API refuse (`staff30.mjs`) | 4 of 4 |

Sample data (`scripts/staging/additive.mjs`): added 2 founders, 3 gallery pictures, 9 reviews, "Sample Saturday market" on 02-01-2027 and the 3 kg batch SAMPLE-3KG;
raw materials and business details were there and were left alone. Fingerprints before and after the sample data: nothing changed, nothing gone.
The walkthrough then sold sample stock and closed the sample market day. Ashwini, the Indigo batch and the Mont Vert day are untouched. No login was changed.

Found: a tiny scrollbar next to the report tabs. Fixed and checked locally; it goes to staging with this commit.
