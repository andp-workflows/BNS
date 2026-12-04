# TASK-02 API log (live API, synthetic data)

Base URL http://localhost:4000, no global prefix. Tokens/passwords never recorded.

| ID | METHOD path | expected | actual status | note |
| --- | --- | --- | --- | --- |
| E1 | POST /customers "Test Log A" +91 90000 00021 | 201 | 201 | phoneNormalized=9000000021 |
| E1 | POST /customers "Test Log A" 9000000021 | 409 | 409 | details.existingCustomers=1 |
| E1 | POST /customers "Test Log B" same phone confirmDifferentPerson | 201 | 201 | notes has shares-phone=true |
| E1 | GET /customers/<A>/possible-duplicates | 200 incl. B SHARED_PHONE | 200 | B listed=true |
| E2 | POST /customers (staff) | 201 | 201 |  |
| E2 | PATCH /customers/<id> (staff) | 200 | 200 | updatedById set=true |
| E2 | POST /customers/<target>/merge (staff) | 403 | 403 | "Forbidden resource" |
| E2 | POST /customers/<target>/merge (owner) | 200 | 200 | moved orders=1 |
| E2 | GET /customers?q=Test Log | 200, source hidden | 200 | source listed=false |
| E2 | GET /customers/<target>/profile | 200, moved order present | 200 | order present=true |
| E3 | POST /customers/<id>/merge self | 400 | 400 | "A customer cannot be merged into itself" |
| E3 | POST /customers/<id>/merge already-merged source | 409 | 409 | "Customer 8c82f003-ed9b-4314-94f6-71b859cce6df is already merged into 6a45b845-7022-4f64-9ec8-b3413e84cd4d" |
| E4 | POST /farmer-market/orders "Walk Test" 9000000002 | 201 + customerId | 201 | customerId set=true |
| E4 | POST /farmer-market/orders "Walk Test" 9000000002 (2nd) | 201 same customer | 201 | same=true |
| E4 | POST /farmer-market/orders "Other Person" 9000000002 | 201 different, flagged | 201 | different=true, flagged=true |
| E5 | POST /inventory/stock-movements GIFT + customerId | 201 | 201 |  |
| E5 | POST /inventory/stock-movements IN + customerId | 400 | 400 | "customerId is allowed only for GIFT or SAMPLE movements" |
| E5 | GET /customers/<id>/profile | 200, 1 gift | 200 | giftsAndSamples=1 |
| E6 | GET /customers/<Test Customer A>/profile | 200; liveDues=300 (Sale.pendingAmount only), ordersAwaitingPayment=1 | 200 | liveDues=300, ordersAwaitingPayment=1, historicalMarkedPending=250, historicalPaymentNotRecorded=300 |
| E7 | CLI import:history preview / commit / commit again | exit 0; 0 new rows on re-run | 0/0/0 | preview: files=1 alreadyImported=0 errors=0 rows=5 anonymous=1 create=1 match=3 possibleDuplicates=0 sharedPhone=0 mismatches=1 PAID=2 PENDING=1 UNKNOWN=2 insertedOrders=0 || commit: files=1 alreadyImported=0 errors=0 rows=5 anonymous=1 create=1 match=3 possibleDuplicates=0 sharedPhone=0 mismatches=1 PAID=2 PENDING=1 UNKNOWN=2 insertedOrders=5 || commit: files=1 alreadyImported=1 errors=0 rows=5 anonymous=1 create=0 match=0 possibleDuplicates=0 sharedPhone=0 mismatches=1 PAID=2 PENDING=1 UNKNOWN=2 insertedOrders=0 / ERP Synthetic Market 5-1-2025.xlsx: already imported (0 new rows) |
| E8 | jest customers.e2e.spec.ts › 8. migration backfill | pass | see test-summary.txt | disposable DB at previous migration; both same-phone rows backfilled |
| C9 | POST /customers/<C>/merge (staff) | 403 | 403 | "Forbidden resource" |
