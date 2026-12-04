# TASK-09 Invoices / Packaging / Dispatch (BRD v1.2 §10.7, §10.9, §10.10) — verification report

Branch `task/09-invoices-dispatch` from `origin/in-progress` (c25afaf). Not pushed. `bhini_naturals`: one read-only SELECT (STEP 0), nothing written.
Krishna's invoice, packaging and dispatch code is the base. No new tables, no new invoice format, no batch/qty-packed fields, no stock changes. All data synthetic.

**STEP 0 (read-only):** order-linked PENDING sales with pendingAmount > 0 in `bhini_naturals` = **0 rows, Rs. 0**.

## Results

| ID | Status | Evidence |
| --- | --- | --- |
| E1 numbering | PASS | INV-2026-0001..0003; 2 parallel creates → 0004 + 0005 (both 201); clock in next year → INV-2027-0001 — api-log.md |
| E2 allowed states | PASS | CONFIRMED / DISPATCHED / DELIVERED 201; PENDING 400; CANCELLED 400; no payment 400 |
| E3 PDF | PASS | "Total Rs. 1,000.00", "Collected Rs. 400.00", "Due Rs. 600.00", "Status PARTIAL", "Mode CASH"; no ₹; business lines only with env set |
| E4 invoices CSV | PASS | 8 rows / Rs. 8000 = API (next-year invoice outside the range excluded) |
| E5 dispatch notes + CSV | PASS | notes saved on a status change and on a notes-only PATCH; CSV by status = GET /dispatches (2 / 0 / 1) |
| E6 packing attribution | PASS | audit `packaging.packed by Task 09 Staff`; order `packedBy` = Task 09 Staff |
| E7 regression | PASS | WEBSITE PARTIAL dispatch 409; DIRECT unpaid 200; stock movements 1 = 1 |
| S1 invoice PDF page | PASS | 01-invoice-pdf-page.png |
| S2 invoices + export | PASS | 02-invoices-list-export.png |
| S3 dispatch notes + export | PASS | 03-dispatch-list-notes-export.png |
| S4 Packed by | PASS | 04-order-detail-packed-by.png |
| R1 TASK01–08 e2e | PASS | 9/9, 8/8, 19/19, 7/7, 5/5, 7/7, 9/9, 12/12 |
| R2 unit | PASS | 218/218 |
| R3 api build / web build | PASS | exit 0 / exit 0 |

**Totals: 14 PASS, 0 FAIL.**

## Gap table

| BRD line | Krishna file / function | Before | Change |
| --- | --- | --- | --- |
| Invoice numbering | `invoice.service.generateInvoiceNumber` | `INV-<year>-<count of ALL invoices + 1>`: never restarts per year, parallel creates collide → 500 | Same format; per IST year = max for that year + 1 inside a transaction; P2002 retried 3 times; never 500 |
| When an invoice can be raised | `invoice.service.createInvoice` | CONFIRMED only | CONFIRMED, DISPATCHED or DELIVERED; payment > 0 rule kept; audited |
| Invoice shows what is owed | `invoice-pdf.service` | "Grand Total ₹…", "Payment Amount ₹…" (₹ glyph missing in the PDF font) | Total / Collected / Due / Status / Mode from `payment/dues.ts`; "Rs. 1,234.00"; business address/phone/email/GSTIN only from env |
| Invoice register | — | none | `GET /reports/export/invoices/csv?from=&to=` + Export on the invoices page |
| Dispatch notes | `dispatch.service.updateDispatchStatus` | Notes only at create | `notes` on PATCH status (also notes-only); edit box on the dispatch page |
| Dispatch register | — | none | `GET /reports/export/dispatch/csv?status=&from=&to=` + Export on the dispatch page |
| Who packed | `packaging.repository.updateStatus` | Not recorded | Audit entry on PACKED; order detail "Packed by X at T" |

## Notes

- **TASK-08 follow-up:** the pushed TASK-08 e2e spec failed `tsc --noEmit` (Jest and the build skip that check). One type annotation fixes it; included in the first commit.
- **Dispatch CSV date:** the dispatch date, or the created date for dispatches not yet shipped.
- **Invoice date** = the moment the invoice is created (unchanged); the year for numbering is taken in Asia/Kolkata.
