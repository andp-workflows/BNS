# TASK-15 · WP-15E — Printed sheets and invoice PDF in the same style

Branch: `task/15e-print-pdf` from `in-progress` @ `96710ea` (WP-15D merged). Synthetic data only (disposable DB `bhini_t13_verify`, seeded by the WP-15C seed; Settings filled with synthetic business details).

## What changed (only the two services the spec allows under `apps/api/src`)

| File | Change |
|---|---|
| `apps/api/src/reports/services/reports-print.service.ts` | Market Day Sheet, Packing / Checking, Day-close, Daily Business Summary: header = leaf mark (inline SVG) + "Bhini Naturals" in bold display type (Bricolage Grotesque if installed, else Segoe UI / Helvetica / Arial); section headings ink with a 2 px sand-500 rule; `thead` cells on sand-100 (the only fill, `print-color-adjust: exact`); ink text; grey-300 cell lines; totals row with a 2 px ink top rule; check boxes with ink borders; headers repeat on each printed page. No patterns. |
| `apps/api/src/invoice/services/invoice-pdf.service.ts` | Header: mark drawn as a vector path (even-odd fill, leaf-700) + business name (Helvetica-Bold) on the left with the business lines; INVOICE, number and date on the right; 2 pt sand-500 rule; Bill To; items as a table (#, Item, Qty, Unit price, Amount) with a sand-100 header row that repeats on a new page; payment block right-aligned with **Total** and **Due** in bold; thank-you line. |

Kept exactly as before: every route, data query and number; the business details logic (Settings first, else `BUSINESS_*` env, lines omitted when empty); every text line the tests read ("Total Rs. 1,000.00", "Phone: …", the business name, …) is still one text call with the same words; "Rs." instead of ₹ (the built-in PDF font has no ₹ glyph); the `<th>` markup of the "Totals by product" footer.

The mark path is exported once in `invoice-pdf.service.ts` (a copy of `packages/ui/src/brand-mark.ts`; the API does not depend on `@bhini/ui`) and imported by the print service. E-MARK checks the two copies are identical.

## Acceptance

| ID | Check | Result | Evidence |
|---|---|---|---|
| E-E2E | TASK-06 7/7, TASK-09 7/7 (invoice PDF lines, E3), TASK-11 5/5 (print routes, Staff access), TASK-13B 3/3 (Totals by product in all 3 prints), TASK-13C 6/6 (Daily Business Summary), TASK-13D 5/5 (PDF business lines from Settings / env / none) | PASS | `e2e-*.txt` |
| E-UNIT | API unit tests 222 passed; `nest build`; API lint | PASS | — |
| E-PRINT ×4 | Each print: 200; mark present; every h3 has a 2 px sand-500 rule; every `thead th` on sand-100; **0** other background fills; all text ink | PASS | `print-*.html/.pdf/.png` |
| E-PDF ×2 | Invoice paid in full (2 lines) and part paid: valid PDF, 1 page, all 10 expected lines present in the extracted text (incl. Settings address and GSTIN), no ₹ | PASS | `invoice-1.pdf`, `invoice-2.pdf`, `.png` |
| E-BW | Greyscale renders of every sample (`*-bw.png`), plus contrast in grey: ink on white 16.8:1; ink on sand-100 header 13.8:1; leaf-700 mark 7.4:1; sand-500 rule 3.2:1; grey-300 lines 2.1:1; sand-100 header band visible (1.22:1) | PASS | `*-bw.png`, run log |
| E-MARK | Mark path in the API = `packages/ui` mark path | PASS | run log |
| E-PALETTE | Colours in the two services: `#1f1d1a #b88a4a #f3e8d3 #4e5e3e #b5b5b5 #ffffff`, all palette | PASS | run log |

## Notes

- A printing PC normally does not have Bricolage Grotesque; the heading then uses Segoe UI Bold (Windows) or Helvetica Bold, as the spec allows ("system fallback for print"). No web font is fetched by the print pages.
- The first run of the sample script was started without its test-database setting. The owner-setup step then pointed at `bhini_naturals`, but it refuses when an Owner already exists, and it did: no change. A read-only check confirmed `bhini_naturals` has no test accounts and no new users. The run that produced this evidence used the disposable DB only.

## Handoff checkpoint

- TASK-15 WPs A–E are done. Left: decisions D52+ (and renumber TASK-14's D51–D55), USER_GUIDE / UAT_CHECKLIST / PROJECT_STATE, full regression. WP-15C-2 (per-route component rework) is open if wanted.
