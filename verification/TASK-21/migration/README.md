# Migration 25 rehearsal (TASK-21 WP-C)

1. **Fresh DB** (`bhini_t21c_e2e`): all 25 migrations applied; `task21c` e2e 3/3 on it.
2. **DB already at migration 24 with data** (`bhini_t21c_prev`): 24 migrations from `task/20-audit`, then `data.sql` (synthetic: one market walk-in sale of 3 × Test Reh Oil, one DIRECT order sale of 2 at an older order price ₹150 while the product is ₹200 today, two market order lines).
   - `before.json`: `check:sale-price` before migration 25.
   - `prisma migrate deploy` applied `20261130000000_sale_unit_price` only.
   - `after.json`: every figure under `same` equals `before.json`; `salesNoPrice` 0, `itemsNoPrice` 0, `orderSalesOff` 0 (the order sale kept ₹150 from its order item), market value 600 = 3 × ₹200 (price at migration time, D90).
