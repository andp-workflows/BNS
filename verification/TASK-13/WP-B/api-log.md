# TASK-13 WP-B API log (e2e, synthetic data, disposable DB)

No tokens or passwords recorded.

| ID | check | expected | actual | note |
| --- | --- | --- | --- | --- |
| B1 | A / B / C pre-ordered, sent, extra, short | A 5/8/3/0 (walk-in not pre-ordered); B 1/0/0/1; C 0/2/2/0 | — | 5/8/3/0; 1/0/0/1; 0/2/2/0 |
| B2 | cancelled pre-order (A 4) left out; totals | preOrdered 6, sent 10, extra 5, short 1 | — | {"preOrdered":6,"sent":10,"extra":5,"short":1} |
| B3 | print views with the section; CSV vs API | market-day, packing, day-close; CSV rows = API | — | market-day, packing, day-close; CSV 4 rows incl. total, equal |
| B4 | Staff: totals, 3 prints, product-totals CSV | 200, 200 200 200, 403 | — | 200, 200 200 200, 403 |
