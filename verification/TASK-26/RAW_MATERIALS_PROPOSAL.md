# Raw materials: recording arrivals (first proposal, kept as a record)

> **Superseded on 25 Dec 2026.** The instruction was to build it now, so it is built and this page is only a record. What was built: D108 in `docs/DECISIONS_PENDING.md` and `REPORT.md`.

**Asked by:** Amrita, 25 Dec 2026: "Want to enter arrived raw materials: where to do that?"
**Decision needed from:** Parth (scope and commercials), then Amrita (the details below). Recorded as D108.

## What the BRD v1.2 says

| Section | Text | Meaning |
|---|---|---|
| 8.1, p. 25 | "Raw-material reference entry against batch and employee" | In scope, **built** |
| 10.17, p. 45–46 | "This module is for reference and accountability only. The current phase does not include … raw-material stock calculation" | Raw-material stock is excluded |
| 8.2, p. 26–27 | Out of scope: "Automatic raw-material deduction", "Full raw-material inventory automation" | Excluded |
| 1.1, p. 7 | "Any functionality not explicitly included in this BRD will be treated as outside the current phase" | Arrivals are not listed, so they need approval |

## What exists today

Raw materials **used** in a batch can be recorded: Batches → open the batch → **Raw materials** → material, quantity, unit, note → **Add**. It is a record only. There is no list of materials, no arrivals and no quantity on hand.

## Proposed smallest version

A **Raw Materials** screen in the Make group, for Owner and Staff:

1. **Receive:** material, quantity, unit (g, kg, ml, L, pcs), date, and optional supplier and note.
2. **Arrivals list:** filter by material and date, download as Excel.
3. **On hand per material:** received minus the quantities recorded as used on batches.
4. Corrections are a new entry with a note, as with batch raw materials today (D32).

**Not included:** prices, purchase orders, supplier accounts, recipes, automatic deduction, low-stock alerts.

## Size and what it touches

Small. It only adds things, and changes no existing screen's behaviour.

| Part | Change |
|---|---|
| Database | One new table (receipts); one additive migration |
| Staff system | One new screen and menu item; the material names are shared with the batch screen |
| Server | Record, list and export arrivals; the activity log records who entered them |
| Tests and manual | New tests and one manual page |

**The main risk is "on hand":** it is only right if every use is recorded on a batch, with the same material name and a unit that converts (kg to g, L to ml). Entries without a quantity cannot be subtracted. If that is not realistic, build steps 1 and 2 only.

## Questions for Amrita, if approved

1. Is a list of arrivals enough, or is the quantity on hand needed?
2. Which materials and units? (An Excel list is fine.)
3. Should suppliers be picked from a list or typed?
