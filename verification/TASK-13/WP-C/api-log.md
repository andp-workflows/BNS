# TASK-13 WP-C API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | check | expected | actual | note |
| --- | --- | --- | --- | --- |
| C1 | Staff / Owner on 10 new routes; bad date | all 403 / all 200; 400 | — | 403 / 200; 400 |
| C2 | orders created / packed / dispatched-delivered-cancelled | DIRECT 3 ₹400, WEBSITE 1 ₹100 / 3 orders 4 units / 1-0-2 | — | {"DIRECT":{"count":3,"value":400},"WEBSITE":{"count":1,"value":100}} / 3 orders 4 units / 1-0-2 |
| C2 | collected CASH / UPI (orders, market) | CASH 80 + 350; UPI 100 + 0 | — | CASH 80 + 350; UPI 100 + 0 |
| C2 | market: sold / pending created / pending now / gift / returned / unaccounted lines | 5 / 200 / 150 / 1 / 2 / 1 | — | 5 / 200 / 150 / 1 / 2 / 1 |
| C2 | out for orders; open dues now vs /payments/dues | 4; 270 = API | — | 4; 270 = 270 |
| C2 | another day (2020-01-01) | all zero | — | all zero |
| C3 | expired / expiring 30d / low (≤10) / out of stock | OLD / SOON / LOW / Test Mist | — | T13C-OLD / T13C-SOON / T13C-LOW / 1 product |
| C4 | Test Oil direct / website / market (pending) / gift / order value | 2 / 1 / 5 (2) / 1 / 300 (cancelled packed order excluded) | — | 2 / 1 / 5 (2) / 1 / 300 |
| C5 | C1 orders (not cancelled) / due; C2 market due; = /payments/dues | 2 / 120; 150; equal | — | 2 / 120; 150; equal for 2 customers |
| C6 | rows by Source | DIRECT 3, WEBSITE 1, MARKET_PRE_ORDER 1 | — | DIRECT 3, WEBSITE 1, MARKET_PRE_ORDER 1 |
