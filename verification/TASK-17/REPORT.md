# TASK-17 report: customer website and shop billing (25 Nov 2026)

## Scope
`apps/shop` (Next.js, port 5100): the customer website and the salesperson's 3-tap billing, following `docs/design/shop/`. It uses existing OPS endpoints only. `git diff a135dee -- apps/api apps/web packages` is empty: no OPS code, endpoint, role, migration or screen changed. Only synthetic data was used. `bhini_naturals` was never written: its insert/update/delete counters are the same before and after (3688 / 466 / 11).

## Commits (branch `task/17-shop`)
| Commit | Content |
|---|---|
| `36f3f32` | Setup, approved design, progress file |
| `4762213` | Shop app, bridge, pages, payments, billing (WP-A to WP-E), unit tests |
| `af1ee04` | Demo tooling, end-to-end suite, fixes it found (WP-F, WP-G) |
| `55e4de9` | Demo guide, decisions, runbook, deploy files, parity, evidence |
| next | Rehearsal, sweep, performance, this report |

## Tests
| Check | Result | Evidence |
|---|---|---|
| Shop unit | 40/40 | `shop-checks/unit.txt` |
| Shop end-to-end (fresh disposable database, production build) | 30/30 | `e2e/summary.txt` |
| axe | 72 screens, 0 serious or critical | E24 (39), E30 (33) |
| Palette lock, typecheck, lint, build | pass | `shop-checks/` |
| Design parity | 78/78 rows present; 68 match, 10 explained exceptions | `design-parity.md`, `screens/` |
| OPS regression after the work | 17/17 suites, 136/136, 227 unit, all checks; identical to the baseline | `baseline/`, `regression/` |
| OPS screen sweep | 120 views, 0 problems, 0 differences from TASK-15 | `ops-sweep/summary.txt` |
| Demo rehearsal | 10/10 steps, recorded, OPS steps clicked in OPS | `demo/walkthrough.webm`, `demo/walkthrough.txt` |
| Performance (production build, this laptop) | First-load JS 166–181 KB, layout shift 0.0000 on every page | `performance.txt` |

Faults the tests found and that were fixed:
- Next bundles each route separately, so error classes and the token-refresh lock existed twice. A lost stock race answered "Something went wrong" instead of the friendly message.
- Accessible names without their visible text; a pulsing label below contrast; round buttons stretched into ovals on touch screens; an order timeline that broke words on phones.

## Decisions
D65–D77 in `docs/DECISIONS_PENDING.md`, all "Built default (TASK-17), awaiting confirmation". The one to read first is **D72**: the brief said an OPEN market sells and a Locked one can't; OPS works the other way round (sales only while LOCKED). OPS was not changed, so the shop follows it.

## Departures from the brief
- **Walk-through data checks** use the OPS API to confirm what the screens show; every action is clicked.
- **Installed app (standalone):** Chrome can't switch display mode in a normal tab, so E23 applies those CSS rules as if it matched. Not tried on a real phone.
- **Playwright** is not added to the repository (no new packages); the scripts use one outside it (`SHOP_PW_DIR`).
- **Git fetch** at the start was not possible (no GitHub login in this shell); the branch starts from the local `in-progress` = `origin/in-progress` = `a135dee`.
- **Sweep screenshots** (32 MB) are kept in `C:\temp\bhini-verify\sweep17-screens`, not committed; the numbers are.

## Known issues
| ID | Issue |
|---|---|
| S1 | An order that is never paid keeps its units reserved until someone cancels it in OPS (D76). |
| S2 | Rate limits, cache and the double-tap guard are in memory: run one shop process. |
| S3 | Without a reverse proxy a visitor can fake the address the limits count. Put the shop behind Caddy or nginx (RUNBOOK §14). |
| S4 | The OPS API's request log shows `GET /customers?q=<mobile>` when the shop finds a customer, as it already does when staff search. The shop itself logs no personal data. |
| S5 | If the network drops exactly while a stall sale is being saved, the salesperson sees an error and should check OPS before saving again (the walk-in endpoint has no repeat protection). |
| S6 | Text in square brackets is waiting for Bhini's words (D69). |
| S7 | Not tested on a real phone or tablet. The demo works on this laptop only. |
| K1 | OPS: 401 messages in the console on a full reload (known since TASK-15, harmless). |

## Blocked on people
| Who | What |
|---|---|
| Parth | Gateway (D68) and `ONLINE` mode (D60); shop domain and proxy (D41, D65); service account on the server (D66); request limits (D77); merge of the release PR |
| Amrita | Real products, approved and priced (D01); photos (D70); words, policies, contact, market timings, delivery areas and charges (D69, D74); confirm D71–D76 |
| Guru | Try the shop on a real phone once it is hosted; update the release PR title and description |
