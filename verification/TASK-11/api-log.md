# TASK-11 API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | check | expected | actual | note |
| --- | --- | --- | --- | --- |
| E1 | Staff on 33 reports data/export routes | all 403 | — | all 403 |
| E1 | Staff on print market-day / packing / day-close | 200 200 200 | — | 200 200 200 |
| E1 | Owner on all 36 routes | all 200 | — | all 200 |
| E2 | Staff · Dashboard (Staff home) | 200 | — | 200 (4 calls) |
| E2 | Staff · Products | 200 | — | 200 (1 calls) |
| E2 | Staff · Batches + batch card | 200 | — | 200 (5 calls) |
| E2 | Staff · Stock | 200 | — | 200 (2 calls) |
| E2 | Staff · Stock movements | 200 | — | 200 (1 calls) |
| E2 | Staff · Orders | 200 | — | 200 (3 calls) |
| E2 | Staff · Customers | 200 | — | 200 (1 calls) |
| E2 | Staff · Market events | 200 | — | 200 (3 calls) |
| E2 | Staff · Payments + Dues | 200 | — | 200 (5 calls) |
| E2 | Staff · Invoices | 200 | — | 200 (2 calls) |
| E2 | Staff · Packaging | 200 | — | 200 (2 calls) |
| E2 | Staff · Dispatch | 200 | — | 200 (2 calls) |
| E3 | dues total / expired / expiring 30d | 1400 / 1 / 2 | — | 1400 / 1 / 2 |
| E3 | dispatch pending / ready / dispatched / delivered | 1 / 1 / 0 / 0 | — | 1 / 1 / 0 / 0 |
| E3 | latest closed market: sent / sold / gift / returned / unaccounted lines / pending ₹; closed-with-unaccounted flag | 10 / 4 / 1 / 0 / 1 / 400; yes | — | 10 / 4 / 1 / 0 / 1 / 400; yes |
| E4 | special-stock-movements CSV rows / qty vs view | 1 / 1 | — | 1 / 1 |
| E4 | employee-activity CSV rows vs view | 6 | — | 6 |
| E4 | market-day CSV customer lines / product total (ordered, sent) | 1 / (4, 10) | — | 1 / (4, 10) |
| E5 | Products | 200 text/csv | — | 200 text/csv |
| E5 | Stock / batch stock | 200 text/csv | — | 200 text/csv |
| E5 | Inventory movements | 200 text/csv | — | 200 text/csv |
| E5 | Orders | 200 text/csv | — | 200 text/csv |
| E5 | Website orders | 200 text/csv | — | 200 text/csv |
| E5 | Payments | 200 text/csv | — | 200 text/csv |
| E5 | Pending payments (dues) | 200 text/csv | — | 200 text/csv |
| E5 | Invoices | 200 text/csv | — | 200 text/csv |
| E5 | Sales | 200 text/csv | — | 200 text/csv |
| E5 | Dispatch | 200 text/csv | — | 200 text/csv |
| E5 | Gift / sample / damage / return | 200 text/csv | — | 200 text/csv |
| E5 | Employee activity (rows) | 200 text/csv | — | 200 text/csv |
| E5 | Employee activity (summary) | 200 text/csv | — | 200 text/csv |
| E5 | Market day sheet | 200 text/csv | — | 200 text/csv |
| E5 | Day-close | 200 text/csv | — | 200 text/csv |
