# TASK-03 API log (e2e suite, synthetic data, disposable DB)

No global prefix. Tokens/passwords never recorded.

| ID | METHOD path | expected | actual status | note |
| --- | --- | --- | --- | --- |
| E1 | POST /products TEST-OIL-25G (owner) | 201 | 201 |  |
| E1 | POST /products TEST-OIL-50G (owner) | 201 | 201 |  |
| E1 | POST /products TEST-OIL-100G (owner) | 201 | 201 |  |
| E1 | POST /products TEST-MIST-100ML (owner) | 201 | 201 |  |
| E1 | POST /products (staff) | 403 | 403 | Forbidden resource |
| E1 | POST /products "test oil" / "25 G" (new sku) | 409 | 409 | A product with this name and variant/size already exists |
| E2 | POST /products inactive + website=true | 400 | 400 | A product can be on the website only when it is active and APPROVED |
| E2 | PATCH /products/:id PROVISIONAL + website=true | 400 | 400 | A product can be on the website only when it is active and APPROVED |
| E2 | POST /products APPROVED + active + website=true | 201 | 201 |  |
| E2 | PATCH /products/:id isActive=false | 200 | 200 |  |
| E3 | CLI prisma db seed ×2 | exit 0/0, 104/104 | 0/0 | BN- products after run 1: 104, after run 2: 104 |
| E4 | POST /bulk-batches TO-T1 10000 G (staff) | 201 | 201 |  |
| E4 | POST /bulk-batches "to-t1" duplicate | 409 | 409 | Bulk batch code TO-T1 is already used by "Test Oil" |
| E5 | POST /bulk-batches/:id/pack 40xoil25 + 40xoil50 + 20xoil100 | 201 | 201 |  |
| E5 | GET /bulk-batches/:id | unpacked 5000, stock 40/40/20, 3 IN, packedBy staff | 200 | unpacked=5000; IN movements=3; packedBy staff=true |
| E6 | POST /bulk-batches/:id/pack 20xoil100 | 201 | 201 |  |
| E6 | GET /bulk-batches/:id | unpacked 3000, same 100g batch, stock 40, no new batch | 200 | unpacked=3000; child batches 3→3 |
| E7 | POST /bulk-batches/:id/pack 31xoil100 | 400 | 400 | Only 3000 g unpacked; this run needs 3100 g |
| E7 | POST /bulk-batches/:id/pack 10xoil25 + 30xoil100 | 400 | 400 | Only 3000 g unpacked; this run needs 3250 g |
| E8 | POST /bulk-batches/:id/pack 20x100 ×2 in parallel | one 201 + one 400 | 400, 201 | Only 1000 g unpacked; this run needs 2000 g |
| E9 | POST /bulk-batches/:id/pack ML product into G bulk | 400 | 400 | Product "Test Mist 100ml" (TEST-MIST-100ML) is packed in ML, but this bulk batch is in G |
| E9 | POST /bulk-batches/:id/pack product without pack weight | 400 | 400 | Product "Test Oil sample" (TEST-OIL-SAMPLE) has no pack weight |
| E9 | POST /bulk-batches/:id/pack inactive product | 400 | 400 | Product "Test Oil 10g" (TEST-OIL-10G) is inactive |
| E9 | POST /bulk-batches/:id/pack units 2.5 | 400 | 400 | ["lines.0.units must be an integer number"] |
| E10 | POST /bulk-batches/:id/wastage 500 (staff) | 403 | 403 | Forbidden resource |
| E10 | POST /bulk-batches/:id/wastage 500 (owner) | 201 | 201 |  |
| E10 | POST /bulk-batches/:id/wastage 600 (owner) | 400 | 400 | Only 500 g unpacked; cannot record 600 g wastage |
| E11 | PATCH /bulk-batches/:id unit=ML after runs | 409 | 409 | Code, formulation and unit cannot change once packing has started |
| E11 | PATCH /bulk-batches/:id manufacturedQuantity=9000 (< 9500) | 400 | 400 | manufacturedQuantity cannot be below packed + wasted (9500 g) |
| E11 | PATCH /bulk-batches/:id expiryDate=2027-06-30 | 200 | 200 |  |
| E11 | PATCH /bulk-batches/:id (staff) | 403 | 403 | Forbidden resource |
| E12 | PATCH /batches/<child 25g> productId → 50g | 409 | 409 | The product of a batch packed from a bulk batch cannot change |
| E12 | PATCH /batches/<direct with movement> productId | 409 | 409 | The product cannot change once the batch has stock movements, sales, market stock or packing lines |
| E12 | PATCH /batches/<fresh direct, no movements> productId | 200 | 200 |  |
| E13 | GET /batches/stock-summary | 200 | 200 |  |
| E13 | GET /batches/stock-summary | Test Oil 100g = 60; summary total = Σ batch stock | 200 | 100g totalStock=60; summary total 145 = Σ Batch.currentQuantity 145; bulk id absent |
| E14 | POST /farmer-market/market-stocks child 25g batch qty 5 | 201 | 201 |  |
| E14 | child 25g batch stock | 40 → 35 | 200 | 40 → 35 |
| S3 | PATCH /products/:id (staff) | 403 | 403 | "Forbidden resource" |
| S9 | POST /bulk-batches/:id/pack 31x100g (3100 > 3000) | 400 | 400 | "Only 3000 g unpacked; this run needs 3100 g" |
| S11 | POST /bulk-batches/:id/wastage (staff) | 403 | 403 | "Forbidden resource" |

E-rows come from the TASK-03 e2e suite (supertest against the app on disposable bhini_task03_e2e); S-rows are proofs against the live API on bhini_task03_verify.
