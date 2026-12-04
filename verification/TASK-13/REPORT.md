# TASK-13 — BRD v1.2 gap closure and release hardening

From `in-progress` at `9ce271c`. One branch per work package, each verified and merged back into `in-progress` in order. Synthetic data and disposable databases only; `bhini_naturals` not written. Details per package: `WP-A/` … `WP-E/REPORT.md`; all numbers: `test-summary.txt`.

## Coverage

| Rows | BRD | Status | Test |
| --- | --- | --- | --- |
| R16, R17, R60, R64 | 10.3, 10.9, 10.11, 12.1.5 | Covered | `task13a.e2e.spec.ts` A1–A16 |
| R45, R84 (OPS side) | 10.6, 12.1.10, §19 | Covered | A6–A8 |
| R27, R28, R04 | 10.4, 12.1.2, 10.1 | Covered | `task13b.e2e.spec.ts` B1–B4; dashboard C-S1 |
| R07, R08, R09 | 10.1, §14, §19 | Covered | C-S1 (dashboard cards = APIs) |
| R69 | §15 | Covered | C2 |
| R70 | §15 | Covered | C3 + D7 (threshold setting) |
| R71 | §15 | Covered | C4, C5 |
| R43 | 10.6 | Covered | C6 |
| R76 | 10.15 | Covered | `task13d.e2e.spec.ts` D1, D2 |
| R23 | 10.3, §13 | Code covered (D3, D4); data BLOCKED (Amrita's count, D50) | |
| R92 | 8.1 | Covered | `docs/USER_GUIDE.md` |
| P03, P04, P08, P24 | §16 | Pass (P04: 3 remaining need major upgrades) | WP-E |
| P06 | §16 | Code Pass (`task13e` E4a–c); value BLOCKED (Parth) | |
| P16 | §16 | PR open, not merged (Parth) | |
| P17 | §16 | Done; 4 real-aggregate files withheld | WP-E |

## Handoff checkpoints

| WP | Branch | Commit | Dirty files | Commands run | Failing tests | Decisions | Next step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A | `task/13a-order-stock` | `20104d3` | none | TASK13A + TASK01–12 e2e, unit, tsc, lint, builds, A-S1..4 | none | D18, D19 defaults; D31 resolved; D45, D46 | WP-B |
| B | `task/13b-market-prep` | `d1795c3` | none | TASK13B, TASK06, TASK11 e2e, tsc, lint, B-S1..3 | none | D47 | WP-C |
| C | `task/13c-dashboard-reports` | `862f98a` | none | TASK13C, TASK11 e2e, tsc, lint, C-S1..4 | none | D49 | WP-D |
| D | `task/13d-settings-import` | `736e79c` | none | TASK13D, TASK05, TASK09 e2e, migrate diff, unit, tsc, lint, D-S1..5 | none | D28 updated, D48, D50 | WP-E |
| E | `task/13e-release-hardening` | `3574a3b`, `de3a549` + evidence commit | none | audit, TASK13E, full regression TASK01–13 (136/136), unit 222, tsc, lint 0 warnings, builds, E-S1..2 | none | D42 updated, D51 | Parth: review and merge the PR; UAT |

## Not in this task

Website UI (R82–R84, separate e-commerce project), backup schedule (R90, hosting), and every row waiting on Amrita or Parth (`docs/DECISIONS_PENDING.md`).
