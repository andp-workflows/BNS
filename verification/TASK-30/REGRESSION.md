# TASK-30 §2: regression on the merged branch, 27 Dec 2026

| What | Result |
|---|---|
| Type checks, lint and palette (api, web, shop, ui), API unit, shop unit | all pass; 240 API unit, 46 shop unit |
| API e2e, 27 suites, TASK-01 to TASK-30 | all pass |
| Website suite E01–E58 (with E38–E44 and E50–E58) | 46 of 46 |
| Website controls on the real screens (`controls.e2e.mjs`) | 29 of 29 |
| Client issues, market, TASK-27, tap budgets, UX-28, TASK-29 | 18, 9, 11, 18, 3 and 9: all pass |
| Dead ends; sweep of every staff screen at 390, 834 and 1440, with axe | 10 of 10; 6 of 6 |
| Smoke | 44 of 44 |
| Crawl (every button and link): Owner, Staff, website at 390 and 1440 | 0 findings |
| Rehearsal of the staging steps on the local demo | sample data adds once and skips the second time; walkthrough 9 of 9; website live check 11 of 11 |

Failed first, then fixed and run again: a TASK-23 API test did not know the new `morePhotos` field; E40 looked for the closed panel too early;
the sweep ran while a page was still loading, then once without the market day it needs; the crawler did not reload addresses with `#`.
Real fault found and fixed: uploads in Settings → Website (see `CONTENT_CONTROLS.md`).
