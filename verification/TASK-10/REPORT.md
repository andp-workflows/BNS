# TASK-10 Employee activity & raw-material references (BRD v1.2 §10.16 batch card, §10.17, §10.18) — verification report

Branch `task/10-employee-raw-materials` from `origin/in-progress` (1b6a98c). Not pushed. `bhini_naturals` not touched.
Krishna's batches, bulk batches, audit log and incentive-summary are the base. One new table (raw-material references). No raw-material stock, suppliers, BOM, consumption, FEFO, payroll or incentive formula. All data synthetic.

## Results

| ID | Status | Evidence |
| --- | --- | --- |
| E1 RM reference | PASS | batchId 201 (Staff A), bulkBatchId 201 (Staff B), both 400, neither 400; on the batch card; lot stock 40 → 40 — api-log.md |
| E2 autocomplete | PASS | distinct names: Beeswax, Coconut oil (Coconut oil entered twice) |
| E3 Krishna attribution | PASS | batch.create + batch.production + batch.pack all by Staff A; card: owner Owner, created/produced/packed by Staff A |
| E4 bulk attribution | PASS | child lot card: bulk created by Owner, packed by Staff B, owner Staff B (current rule) |
| E5 summary by employee | PASS | exact counts — see the reconciliation table below |
| E6 by product / batch | PASS | same grand totals: 8 activities, 140 units, stock qty 1 |
| E7 date filter + CSV | PASS | before-marker window excludes E5 activity; CSV 3 rows / total 8 = API |
| E8 legacy shape | PASS | no params → same array with keys email, employeeName, isActive, role, totalActivities, totalQuantity, userId |
| E9 access | PASS | Staff: filtered summary 403, CSV 403, legacy call 200 |
| E10 no side effects | PASS | movements / orders / payments / sales and lot stock unchanged after R1–R3 actions |
| S1 batch card | PASS | 01-batch-card-people-raw-materials.png |
| S2 bulk RM | PASS | 02-bulk-batch-raw-materials.png |
| S3 by employee | PASS | 03-employee-summary-by-employee.png |
| S4 by batch | PASS | 04-employee-summary-by-batch.png |
| S5 CSV with filters | PASS | 05-summary-csv-export-with-filters.png (3 rows = API 3) |
| R1 TASK01–09 e2e | PASS | 9/9, 8/8, 19/19, 7/7, 5/5, 7/7, 9/9, 12/12, 7/7 |
| R2 unit / tsc / lint | PASS | 218/218; full tsc 0; lint clean on changed files |
| R3 api build / web build | PASS | exit 0 / exit 0 |

**Totals: 18 PASS, 0 FAIL.**

## E5 reconciliation (activity after the E5 marker)

| Employee | Scenario | Counts | Units packed | Stock qty | Total |
| --- | --- | --- | --- | --- | --- |
| Staff A | 1 lot, 1 production, 1 pack of 40, 2 RM refs | BATCH_CREATED 1, PRODUCTION_ENTRY 1, PACKING 1, RAW_MATERIAL_REF 2 | 40 | 0 | 5 |
| Staff B | 1 bulk pack run of 100, 1 market gift | PACKING 1, MARKET_ENTRY 1 | 100 | 1 | 2 |
| Owner | 1 payment | PAYMENT_UPDATE 1 | 0 | 0 | 1 |
| **Total** | | | **140** | **1** | **8** |

The two packs also wrote IN stock movements (40 and 100). STOCK_UPDATE = 0, so they are not counted again. By product: Test Soap 100g 6, Test Oil 25g 1, (no product) 1 = 8. By batch: T10-L5 5, T10-L0 1, TO-T10/TEST-T10-OIL-25G 1, (no batch) 1 = 8.

## Schema change (the only one)

`RawMaterialReference` (`raw_material_references`), migration `20261120000000_raw_material_references`: id, batchId?, bulkBatchId?, materialName, quantity Decimal(12,2)?, unit?, note?, createdById → User, createdAt; indexes on batchId, bulkBatchId, createdById; foreign keys RESTRICT (a reference can never be orphaned). **Why:** BRD 10.17 asks which raw materials went into a batch, and no existing table can hold a material name per batch. It never touches stock.

## Gap table

| BRD line | Krishna file / function | Before | Change |
| --- | --- | --- | --- |
| 10.17 raw materials per batch | — | Nowhere to record them | `RawMaterialReference` + `POST/GET /raw-material-references`, `/materials`; "Raw materials" section on the batch card and the bulk batch page |
| 10.16 batch card: who did what | `batch.repository` createBatch / createBatchProduction / packBatchProduction | Only `batchOwnerId` and the stock movement's user; who created or produced was not recorded | Audit `batch.create`, `batch.production`, `batch.pack` (with the IN movement's id); `GET /batches/:id/card` shows owner, creator, producer, packer, RM refs, movements with user |
| Child-lot owner | `bulk-batches.service` pack | Owner = packer | Unchanged; comment added; creator shown separately |
| 10.18 employee activity | `reports.service.getIncentiveActivityReport` | Stock movements per user only (packing counted as stock IN, payments/RM/production invisible) | Same response with no params; with params: counts per activity type by employee / product / batch, one source per type, Owner only, CSV; "Employee summary" page |

## Notes

- **Legacy Krishna packs:** a pack recorded before this task has no `batch.pack` entry. Its IN movement (note "Packed production …") is counted as PACKING via the note prefix (marked shortcut in `activity-summary.ts`); new packs use the audit link.
- **Market:** sending stock to a market writes an OUT movement with the market day, so it counts as MARKET_ENTRY for whoever sent it.
- **Not counted:** bulk wastage and order/customer/product creation are not in the BRD 10.18 list.
