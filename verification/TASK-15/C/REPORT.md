# TASK-15 · WP-15C — OPS screens on the Bhini palette, phone-ready

Branch: `task/15c-ops-screens` from `in-progress` @ `f8c46c6` (WP-15B merged). Synthetic data only: disposable DB `bhini_t13_verify`, seeded by the sweep (3 products, 4 batches, 2 customers, 3 market days, 3 orders, a bulk batch). E2E suites ran each on their own fresh DB.

## Commits (in order)

| Commit | What |
|---|---|
| `e9b6d96` | `chore: normalise line endings`: `.gitattributes` (`* text=auto eol=lf`, binaries marked). The index was already LF everywhere, so `git add --renormalize .` changed no content. The CRLF/mixed endings were in the **working tree** only (`core.autocrlf=true`, and my codemods inserted LF lines into CRLF files). The working tree is now LF. |
| `d92410b` | Palette codemod: 1,603 class tokens in 33 files mapped to tokens (only class tokens changed; word-diff checked). `palette-lock.css` imported. Web `lint` now runs `check-palette.mjs`. |
| `d426eb3` | `StackTable` on all 42 tables, `StatusPill` for statuses, `bh-error` error pattern, primary buttons sand-500 + ink, display font for h1/h2, 44 px touch targets on coarse pointers, sticky action bars, labelled selects, compact sidebar. |
| `db663cf` | Keyboard-open fix: at phone width the tab bar steps aside while typing, and `scroll-padding` keeps the focused field clear of the bars. |
| `f7e7229` | `StackTable` labels footer rows too (Totals on "Preparation by product"). |

The line-ending commit was moved first by cherry-picking the three WP-15C commits onto it. The branch had never been pushed, and the final tree is byte-identical (checked).

Diff of the WP-15C work with line endings ignored or not: the same (34 files, +425/−264 for `d426eb3`).

## Acceptance

| ID | Check | Result | Evidence |
|---|---|---|---|
| C-E2E | All 17 API e2e suites (136 tests) + unit (222) + API/web tsc and lint | PASS | regression log |
| C-GREP | `grep -rE "(slate\|amber\|emerald\|green\|red\|blue\|indigo\|sky)-[0-9]" apps/web/src` → nothing; web `lint` fails on any non-palette class | PASS | `check-palette.mjs` |
| C-SWEEP | Every route (20, incl. `/customers/[id]`, `/batches/bulk/[id]`, `/activity/summary`, `/stock/import`) × 390/834/1440 × Owner/Staff: axe 0 serious/critical (all rules, incl. colour contrast), no horizontal scroll | PASS 120/120 | `screens/*.png`, `sweep.json`, `run-log.txt` |
| C-TOUCH | At 390 (coarse pointer active): no visible button/select/field under 44 px on any route; no table button spilling out of its card | PASS 40/40 | `sweep.json` (`touch`) |
| C-MARKET-390 | Open LOCKED market day (all panels) at 390: 23 controls, none under 44 px, none past the edge, no page overflow | PASS | `market-day-panels-390.png` |
| C-KB-* | Keyboard open (390 × 460): every field of the new order, payment, stock movement, packaging and add-customer forms focused in turn. The field and Save stay visible (not under the top bar or action bar) and the tab bar is hidden while typing | PASS 5/5 | `keyboard-*-390.png`, `keyboard.json` |

### Your checks (pasted list)

1. **Line endings:** done, in its own commit first (see above).
2. **Committed, then rerun from a clean commit:** the sweep, keyboard and market checks ran from `f7e7229` with a clean tree. Earlier rounds were deleted; this folder holds only the rerun.
3. **No empty "Error:" boxes:** all 36 `bh-error` uses render only when there is a message: `{error && …}`, `if (error) return …`, `error ? … :`, or under a condition with fixed text (`exceeds`, "No unexpired batch…"). The one unguarded use (`customers/[id]`, no profile) shows `error || "Customer not found."` after the loading check, so it always has text. The "Error:" prefix is generated CSS, so the message text itself is unchanged.
4. **44 px rule:** applies only to coarse pointers. Nothing under 44 px and no spill on any route at 390; the open market day passes too. At desktop (mouse) table buttons keep their compact size.
5. **Pill words unchanged:** from the diff, every pill shows the exact words the page showed before. Examples: "Open", "Fully packed", "Unaccounted", "OK", "APPROVED", "PROVISIONAL", raw statuses such as `LOCKED`/`PACKED`/`PENDING`, and "Pay: …", "Inv: …", "Disp: …". Only the tint, icon and border changed.
6. **Action bar with keyboard open:** this was **not** safe before: the tab bar, action bar and top bar took about 190 px of a roughly 450 px keyboard-open screen, and a focused field could scroll under the bar. Fixed in `db663cf`. Now 5/5 forms pass.

## What WP-15C did **not** do (spec route notes still open)

The acceptance checks above all pass, and every route has the palette, phone cards, pills, the error pattern and touch targets. The per-route **component** restructuring in the spec table was not done, to keep behaviour unchanged. Each item is a markup refactor of logic-heavy pages:

- `PageHeader` / `Card` / `Toolbar` components: pages keep their own header and card markup (restyled via tokens and the display font), not the shared components.
- Loading uses "Loading…" text, not `Skeleton`. Empty states are not `EmptyState`. Success notices stay inline (leaf boxes), not `Toast`.
- Orders: filters not in a `FilterPanel` sheet; order detail not in a side `Sheet`.
- Customers: no profile tabs; merge not in a `Dialog`.
- Payments: dues total not a `StatTile`; collect flow not in a `Sheet` with `SegmentedControl`.
- Packaging: batch choice not selectable cards (still the existing pick list, sorted by expiry, nothing pre-selected).
- Dispatch/Invoices: table with pills, no status board/tabs.
- Stock: expiry filter not a `SegmentedControl`; movement form not in a `Sheet`.
- Batches: no `KeyValue`/`Timeline` card; pack screen without `QuantityStepper`.
- Activity: no `Tabs`. Users: create/edit not in a `Sheet`. Settings: import without `FileDrop`.

These can follow as a WP-15C-2, one module group per commit, with the same sweep.

## Handoff checkpoint

- Next: WP-15D (`BillingPad` in the market day) on `task/15d-billing-pad` from `in-progress` after this merge.
- Phone forms that want the sticky bar add `bh-actionbar` to the submit row; error messages use `bh-error`; tables just get `<StackTable>` around them.
