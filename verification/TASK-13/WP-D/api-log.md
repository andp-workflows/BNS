# TASK-13 WP-D API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | check | expected | actual | note |
| --- | --- | --- | --- | --- |
| D1 | Staff PATCH / Owner PATCH / Staff GET; audit; bad GSTIN | 403 / 200 / 200; settings.update by Owner; 400 | — | 403 / 200 / 200; settings.update by Owner; 400 |
| D2 | PDF business lines: settings / env fallback / none | settings values / env values / omitted | — | Phone: +91 90000 00134, GSTIN: 27ABCDE1234F1Z5 / Phone: TEST-ENV-PHONE, GSTIN: TEST-ENV-GSTIN / none |
| D3 | dry run of 12 rows | 4 OK + 1 WARNING (past expiry) + 7 ERROR (unknown SKU, inactive, bad date, qty 0, other product, already exists, repeated); nothing written | — | 4 OK + 1 WARNING + 7 ERROR; batches/movements unchanged |
| D4 | confirm / re-run / Staff import + template / Owner template | 5 imported (owner, IN, note), audit / 0 imported, "already exists" / 403 403 / 200 | — | 5 imported, audit stock.opening_import / 0 imported / 403 403 200 |
| D7 | stock-attention low list at threshold 10 → 4 | EXIST 4, NEW-2 8, NEW-4 3.5 → NEW-4 only | — | T13D-EXIST, T13D-NEW-2, T13D-NEW-4 → T13D-NEW-4 |
