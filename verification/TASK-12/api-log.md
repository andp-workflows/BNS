# TASK-12 API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | check | expected | actual | note |
| --- | --- | --- | --- | --- |
| E1 | NODE_ENV=production, no CORS_ORIGINS | exit ≠ 0, "CORS_ORIGINS" is required | — | exit 1; "CORS_ORIGINS" is required |
| E1 | NODE_ENV=production + CORS_ORIGINS (2 origins) | starts; GET /health 200; listed origin allowed, other not | — | started, /health 200; allow-origin https://ops.example.test / other origin: none |
| E2 | production / production + SWAGGER_ENABLED=true | 404 (log "disabled") / 200 (log URL) | — | 404 (Swagger Docs: disabled) / 200 (Swagger Docs: http://localhost:4124/api/docs) |
| E6 | POST /products Test Oil 25g | 201 | 201 |  |
| E6 | POST /products Test Oil 50g | 201 | 201 |  |
| E6 | POST /products Test Oil 100g | 201 | 201 |  |
| E6 | POST /bulk-batches 10000 g | 201 | 201 |  |
| E6 | POST /bulk-batches/:id/pack 40×25g + 10×50g + 10×100g (Staff) | 201 | 201 |  |
| E6 | POST /raw-material-references on the bulk batch (Staff) | 201 | 201 |  |
| E6 | bulk unpacked after packing 2500 g | 7500 | — | 7500 |
| E6 | POST market-days (venue) | 201 | 201 |  |
| E6 | POST market-stocks 10 × 25g | 201 | 201 |  |
| E6 | PATCH market day LOCKED (Staff) | 200 | 200 |  |
| E6 | walk-in 2 PENDING ₹200 (with phone) | 201 | 201 |  |
| E6 | walk-in 3 PAID cash | 201 | 201 |  |
| E6 | market GIFT 1 | 201 | 201 |  |
| E6 | market RETURNED 4 (the rest) | 201 | 201 |  |
| E6 | PATCH market day CLOSED (Staff) | 200 | 200 |  |
| E6 | PATCH /sales/:id/payment collect ₹200 (Staff) | 200 | 200 |  |
| E6 | market: unaccounted lines at close / market due before → after collect | 0 / 200 → 0 | — | 0 / 200 → 0 |
| E6 | POST /orders DIRECT 2 item(s) | 201 | 201 |  |
| E6 | POST /payments ₹100 (part) | 201 | 201 |  |
| E6 | PATCH order CONFIRMED | 200 | 200 |  |
| E6 | POST /invoices | 201 | 201 |  |
| E6 | POST /packagings | 201 | 201 |  |
| E6 | PATCH packaging PACKED | 200 | 200 |  |
| E6 | POST /dispatches | 201 | 201 |  |
| E6 | PATCH dispatch READY | 200 | 200 |  |
| E6 | PATCH dispatch DISPATCHED (DIRECT, part paid) | 200 | 200 |  |
| E6 | PATCH dispatch DELIVERED | 200 | 200 |  |
| E6 | DIRECT order status / payment / due | DELIVERED / PARTIAL / 260 | — | DELIVERED / PARTIAL / 260 |
| E6 | POST /orders WEBSITE 1 item(s) | 201 | 201 |  |
| E6 | PATCH order CONFIRMED | 200 | 200 |  |
| E6 | POST /packagings | 201 | 201 |  |
| E6 | PATCH packaging PACKED | 200 | 200 |  |
| E6 | POST /dispatches | 201 | 201 |  |
| E6 | PATCH dispatch READY | 200 | 200 |  |
| E6 | PATCH dispatch DISPATCHED (WEBSITE unpaid) | 409 | 409 | Website orders must be paid before dispatch |
| E6 | POST /payments ₹300 (full) | 201 | 201 |  |
| E6 | PATCH dispatch DISPATCHED (WEBSITE paid) | 200 | 200 |  |
| E6 | lot stock = Σ countsAgainstLot movements | equal per lot | — | g25 34 = 34; g50 10 = 10; g100 10 = 10 |
| E6 | dues | total 260, one row (the DIRECT order) | — | total 260, 1 row(s) |
| E6 | dashboard sources: dispatch P/R/D/Del; market sent/sold/gift/returned/unaccounted | 0/0/1/1; 10/5/1/4/0 (movements OUT 10 = sent, GIFT 1, RETURN 4) | — | 0/0/1/1; 10/5/1/4/0 (movements OUT 10, GIFT 1, RETURN 4) |
| E6 | employee summary Staff |  | — | {"RAW_MATERIAL_REF":1,"PACKING":3,"MARKET_ENTRY":4,"PAYMENT_UPDATE":3,"ORDER_PACKED":2} |
| E6 | employee summary Owner |  | — | {"BATCH_CREATED":1,"MARKET_ENTRY":1} |
| E5 | backup:db with BACKUP_KEEP=2 (2 old dumps + 1 unrelated file present) | exit 0; new dump + newest old kept; oldest removed; other file untouched; no password in output | — | exit 0; files: bhini_<db>_20200102_0000.dump, bhini_<db>_20261118_2319.dump, other.dump; password in output: no |
| E5 | pg_restore into a new DB; row counts per table | 29 tables equal | — | 29 tables, 90 rows, differences: none |
| E3 | 11 × POST /auth/login (wrong password) from one IP; then GET /users/me + /products with a token | 10 × 401, then 429; 200 200 | — | 10 × 401, then 429; 200 200 |
