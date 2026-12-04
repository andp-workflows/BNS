Bhini Naturals API -- Swagger Testing Guide

This document contains the test data, IDs, request bodies, and expected
results used for testing the Bhini Naturals backend through Swagger.


Swagger URL

Local Swagger documentation:

http://localhost:4000/api/docs


Start the API from apps/api:

pnpm dev


1. Authentication

Login

Endpoint: POST /auth/login


Request body:

{
  "email": "<TEST_USER_EMAIL>",
  "password": "<TEST_USER_PASSWORD>"
}

Expected result: 200 OK

The response contains: - accessToken - refreshToken

Use the credentials of an active test user configured locally.
Swagger Authorization

Copy the accessToken.

Click Authorize in Swagger.

Paste only the JWT token.

Do not add Bearer manually.

Swagger will send:

Authorization: Bearer <accessToken>


2. Current User

Get Current User

Endpoint: GET /users/me

Requires JWT authorization.

Expected result: 200 OK

The response contains the authenticated user's safe details, such as:

{
  "id": "<user-id>",
  "fullName": "<user-name>",
  "email": "<test-user-email>",
  "role": "ADMIN",
  "isActive": true
}


3. Test User ID

The user ID used during batch and stock movement testing:

2cbb032c-25a6-494f-9fad-39cf7a1d602b

Used as: - Batch owner - Stock movement user


4. Product Testing

Test Product

Product name: Neem Soap

Variant / Size: 100g

Product ID:

93108a43-5d75-4a8f-a224-0ff9b721c3c8

Create Product

Endpoint: POST /products

Request body:

{
  "productName": "Neem Soap",
  "variantOrSize": "100g",
  "sellingPrice": 120,
  "isActive": true,
  "isWebsiteAvailable": true
}

Expected result: 201 Created

Get All Products

Endpoint: GET /products

Expected result: 200 OK

Get Product by ID

Endpoint: GET /products/{id}


Use:

93108a43-5d75-4a8f-a224-0ff9b721c3c8

Expected result: 200 OK

Update Product

Endpoint: PATCH /products/{id}


Use:

93108a43-5d75-4a8f-a224-0ff9b721c3c8

Request body:

{
  "sellingPrice": 130,
  "isWebsiteAvailable": false
}

Expected result: 200 OK

Duplicate Product Validation

Use the same create-product request again.

Expected result: 409 Conflict

This confirms that the same product name + variant/size combination
cannot be duplicated.


5. Batch Testing

Test Batch

Batch ID:

8e67b432-05cc-487e-9c6f-af33a401ef9a

Product ID:

93108a43-5d75-4a8f-a224-0ff9b721c3c8

Batch owner ID:

2cbb032c-25a6-494f-9fad-39cf7a1d602b

Final tested batch number:

NS-2026-001-UPDATED

Final tested planned quantity:

150

Final tested current quantity after stock movement tests:

80

Create Batch

Endpoint: POST /batches

Request body:

{
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "batchNumber": "NS-2026-DEMO-001",
  "expiryDate": "2027-12-31",
  "plannedQuantity": 100,
  "batchOwnerId": "2cbb032c-25a6-494f-9fad-39cf7a1d602b"
}

Expected result: 201 Created

When a batch is created, currentQuantity is initialized from
plannedQuantity.

Get All Batches

Endpoint: GET /batches

Expected result: 200 OK

Get Batch by ID

Endpoint: GET /batches/{id}

Use:

8e67b432-05cc-487e-9c6f-af33a401ef9a

Expected result: 200 OK

Update Batch

Endpoint: PATCH /batches/{id}

Use:

8e67b432-05cc-487e-9c6f-af33a401ef9a

Update current quantity

{
  "currentQuantity": 80
}

Expected result: 200 OK

Update expiry date

{
  "expiryDate": "2028-12-31"
}

Expected result: 200 OK

Update planned quantity

{
  "plannedQuantity": 150
}

Expected result: 200 OK

Important: changing plannedQuantity does not automatically change
currentQuantity.

Update batch number

{
  "batchNumber": "NS-2026-001-UPDATED"
}

Expected result: 200 OK


6. Batch Validation Tests

Duplicate Batch Number

Create another batch using an already existing batch number.

Expected result: 409 Conflict

Invalid Product

{
  "productId": "00000000-0000-0000-0000-000000000000",
  "batchNumber": "INVALID-001",
  "expiryDate": "2027-12-31",
  "plannedQuantity": 100,
  "batchOwnerId": "2cbb032c-25a6-494f-9fad-39cf7a1d602b"
}

Expected result: 404 Product not found

Invalid Batch Owner

{
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "batchNumber": "INVALID-OWNER-001",
  "expiryDate": "2027-12-31",
  "plannedQuantity": 100,
  "batchOwnerId": "00000000-0000-0000-0000-000000000000"
}

Expected result: 404 Batch owner not found


7. Inventory / Stock Movement Testing

Inventory and stock movement are implemented together.

The batch stores the current finished-goods stock:

Batch.currentQuantity

Stock movements record why/how that quantity changed.

Stock Movement User

2cbb032c-25a6-494f-9fad-39cf7a1d602b

Stock Movement Batch

8e67b432-05cc-487e-9c6f-af33a401ef9a

Stock Movement Product

93108a43-5d75-4a8f-a224-0ff9b721c3c8

Stock Movement -- IN

Endpoint: POST /inventory/stock-movements

{
  "batchId": "8e67b432-05cc-487e-9c6f-af33a401ef9a",
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "userId": "2cbb032c-25a6-494f-9fad-39cf7a1d602b",
  "movementType": "IN",
  "quantity": 20,
  "note": "Additional finished stock added"
}

Tested result: 201 Created

Stock calculation:

80 + 20 = 100

Stock Movement -- OUT

{
  "batchId": "8e67b432-05cc-487e-9c6f-af33a401ef9a",
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "userId": "2cbb032c-25a6-494f-9fad-39cf7a1d602b",
  "movementType": "OUT",
  "quantity": 15,
  "note": "Market sale"
}

Tested result: 201 Created

Stock calculation:

100 - 15 = 85

Stock Movement -- DAMAGE

{
  "batchId": "8e67b432-05cc-487e-9c6f-af33a401ef9a",
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "userId": "2cbb032c-25a6-494f-9fad-39cf7a1d602b",
  "movementType": "DAMAGE",
  "quantity": 5,
  "note": "Damaged during packing"
}

Tested result: 201 Created

Stock calculation:

85 - 5 = 80

Negative Stock Validation

{
  "batchId": "8e67b432-05cc-487e-9c6f-af33a401ef9a",
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "userId": "2cbb032c-25a6-494f-9fad-39cf7a1d602b",
  "movementType": "OUT",
  "quantity": 500,
  "note": "Invalid test"
}

Tested result: 400 Bad Request

Expected message:

Stock quantity cannot be less than 0

The system prevents the batch stock from becoming negative.


8. Stock Movement History

Get All Stock Movements

Endpoint: GET /inventory/stock-movements

Expected result: 200 OK

The tested movement history contains:

IN       20
OUT      15
DAMAGE   5

Each movement record contains:

Movement ID

Batch ID

Product ID

User ID

Movement type

Quantity

Note

Created timestamp

Get Single Stock Movement

Endpoint: GET /inventory/stock-movements/{id}

Use any movement ID returned by GET /inventory/stock-movements.

Expected result: 200 OK

9. Farmer Market / Pre-Orders Testing

The Farmer Market module supports market-day creation, farmer market
pre-orders, order items, market-day locking, and fetching orders for a
specific market day.


Test Market Day

Market Day ID:

cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8

Market Date:

2026-09-27


Create Market Day

Endpoint: POST /farmer-market/market-days

Request body:

{
  "marketDate": "2026-09-27"
}

Expected result: 201 Created

A market day is created with:

status: DRAFT


Duplicate Market Day Validation

Create another market day using the same date:

{
  "marketDate": "2026-09-27"
}

Expected result: 409 Conflict

Expected message:

A market day already exists for this date


Get All Market Days

Endpoint: GET /farmer-market/market-days

Expected result: 200 OK


Get Market Day by ID

Endpoint: GET /farmer-market/market-days/{id}

Use:

cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8

Expected result: 200 OK


Invalid Market Day

Use an invalid UUID:

00000000-0000-0000-0000-000000000000

Expected result: 404 Market day not found


10. Farmer Market Pre-Order Testing

Test Order ID:

7c754561-d493-4580-b181-1e32fe7df1cd

Market Day ID:

cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8

Test Product ID:

93108a43-5d75-4a8f-a224-0ff9b721c3c8

Test User ID:

2cbb032c-25a6-494f-9fad-39cf7a1d602b


Create Pre-Order

Endpoint: POST /farmer-market/orders

Request body:

{
  "marketDayId": "cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8",
  "orderType": "PRE_ORDER",
  "customerName": "Rahul Sharma",
  "customerPhone": "9876543210"
}

Expected result: 201 Created

The order is associated with the selected market day and the
authenticated/test user.


Add Product to Pre-Order

Endpoint: POST /farmer-market/order-items

Request body:

{
  "orderId": "7c754561-d493-4580-b181-1e32fe7df1cd",
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "quantity": 10
}

Expected result: 201 Created


Get Pre-Order by ID

Endpoint: GET /farmer-market/orders/{id}

Use:

7c754561-d493-4580-b181-1e32fe7df1cd

Expected result: 200 OK

The response contains the order details and its order items.


Get Orders for a Market Day

Endpoint: GET /farmer-market/market-days/{marketDayId}/orders

Use:

cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8

Expected result: 200 OK

The response contains all farmer market orders associated with the
selected market day, including their order items.


Invalid Order ID

Use:

00000000-0000-0000-0000-000000000000

Endpoint:

GET /farmer-market/orders/{id}

Expected result: 404 Farmer market order not found


Invalid Product Validation

Use an invalid product UUID while creating an order item:

{
  "orderId": "7c754561-d493-4580-b181-1e32fe7df1cd",
  "productId": "00000000-0000-0000-0000-000000000000",
  "quantity": 10
}

Expected result: 404 Product not found


11. Market Day Locking Validation

Market days can be moved from DRAFT to LOCKED status.

Update Market Day Status

Endpoint: PATCH /farmer-market/market-days/{id}/status

Use:

cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8

Request body:

{
  "status": "LOCKED"
}

Expected result: 200 OK

The market day status changes from DRAFT to LOCKED.


Locked Market Day -- Order Validation

After the market day is LOCKED, creating another order for the same
market day should fail.

Endpoint: POST /farmer-market/orders

Request body:

{
  "marketDayId": "cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8",
  "orderType": "PRE_ORDER",
  "customerName": "Test Customer",
  "customerPhone": "9876543210"
}

Expected result: 409 Conflict

Expected behavior:

Orders can only be created for a market day in DRAFT status.


Locked Market Day -- Order Item Validation

After the market day is LOCKED, adding a new item to an order belonging
to that market day should fail.

Endpoint: POST /farmer-market/order-items

Request body:

{
  "orderId": "7c754561-d493-4580-b181-1e32fe7df1cd",
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "quantity": 5
}

Expected result: 409 Conflict

Expected behavior:

Order items can only be added while the market day is in DRAFT status.


12. Farmer Market Testing Summary

Tested Farmer Market functionality:

Market Day creation              → 201
Duplicate Market Day             → 409
Get All Market Days              → 200
Get Market Day by ID             → 200
Invalid Market Day               → 404

Pre-Order creation               → 201
Order Item creation              → 201
Get Order by ID                  → 200
Get Orders by Market Day         → 200
Invalid Order ID                 → 404
Invalid Product                  → 404

Market Day LOCKED                → 200
Order on LOCKED Market Day       → 409
Order Item on LOCKED Market Day  → 409

13. Customer Management Testing

The Customer Management module supports customer creation, customer listing, customer lookup by ID, and search by customer name, phone, or email.

### Create Customer

Endpoint: POST /customers

Request body:

{
  "customerName": "Rahul Sharma",
  "phone": "9876543210",
  "email": "rahul@example.com",
  "address": "Pune, Maharashtra",
  "notes": "Prefers UPI payments"
}

Expected result: 201 Created

### Create Customer with Optional Fields

Only the customer name is required.

Request body:

{
  "customerName": "Amit Patel"
}

Expected result: 201 Created

### Get All Customers

Endpoint: GET /customers

Expected result: 200 OK

The response contains the list of customers ordered by creation time.

### Get Customer by ID

Endpoint: GET /customers/{id}

Use a customer ID returned by POST /customers or GET /customers.

Expected result: 200 OK

The response contains the customer's details.

### Customer Not Found

Use:

00000000-0000-0000-0000-000000000000

Endpoint: GET /customers/{id}

Expected result: 404 Customer not found

### Search Customers

Endpoint: GET /customers/search?search=Rahul

The search value can match:

- Customer name
- Phone number
- Email address

Expected result: 200 OK

Example:

GET /customers/search?search=9876543210

Expected result: 200 OK

### Empty Search Validation

Endpoint: GET /customers/search

Expected result: 400 Bad Request

Expected message:

Search value is required

The same validation applies when the search value contains only spaces.

### Invalid Phone Validation

Endpoint: POST /customers

Request body:

{
  "customerName": "Test Customer",
  "phone": "12345"
}

Expected result: 400 Bad Request

### Invalid Email Validation

Endpoint: POST /customers

Request body:

{
  "customerName": "Test Customer",
  "email": "invalid-email"
}

Expected result: 400 Bad Request

### Update Customer

Endpoint: PATCH /customers/{id}

Use a customer ID returned by POST /customers or GET /customers.

Request body:

{
  "notes": "Updated customer notes"
}

Expected result: 200 OK

The customer details are updated successfully.

### Deactivate Customer

Endpoint: PATCH /customers/{id}

Request body:

{
  "isActive": false
}

Expected result: 200 OK

The customer's isActive value changes to false.

### Activate Customer

Endpoint: PATCH /customers/{id}

Request body:

{
  "isActive": true
}

Expected result: 200 OK

The customer's isActive value changes back to true.

### Customer Testing Summary

Create Customer                  → 201
Create Customer (name only)     → 201
Get All Customers               → 200
Get Customer by ID              → 200
Customer Not Found              → 404
Search by Name                  → 200
Search by Phone                 → 200
Empty Search                   → 400
Invalid Phone                   → 400
Invalid Email                   → 400
Update Customer                 → 200
Deactivate Customer             → 200
Activate Customer               → 200


14. Order Management Testing

The Order Management module supports direct/website orders, customer association,
order items, product association, and fetching orders with their related details.

### Test Customer

Customer ID used for order testing:

b731fc76-cb30-49ea-8ef0-4a4e48aad8ec

Customer:

Amit Patel
Test Product

Product used for order-item testing:

Product: Neem Soap
Variant / Size: 100g
Product ID:
93108a43-5d75-4a8f-a224-0ff9b721c3c8
Create Basic Order

Endpoint:

POST /orders

Request body:

{
  "customerId": "b731fc76-cb30-49ea-8ef0-4a4e48aad8ec",
  "orderType": "DIRECT",
  "notes": "Test direct order"
}

Expected result:

201 Created

The order is created with:

Customer association
Order type
Default status: PENDING
Optional notes
Get All Orders

Endpoint:

GET /orders

Expected result:

200 OK

The response contains the list of orders along with their associated
customer and order items.

Create Order with Product Item

Endpoint:

POST /orders

Request body:

{
  "customerId": "b731fc76-cb30-49ea-8ef0-4a4e48aad8ec",
  "orderType": "DIRECT",
  "notes": "Test order with product item",
  "items": [
    {
      "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
      "quantity": 2,
      "unitPrice": 149
    }
  ]
}

Expected result:

201 Created

The response contains:

Order details
Customer details
Order item
Product details
Quantity
Unit price

Tested order ID:

62b3dd17-ec17-4b93-8411-4455b0cef014

Tested order item:

Product: Neem Soap
Quantity: 2
Unit Price: 149
Get Order by ID

Endpoint:

GET /orders/{id}

Use:

62b3dd17-ec17-4b93-8411-4455b0cef014

Expected result:

200 OK

The response contains the order details along with:

Customer
Order items
Product details
Order Testing Summary

Create Basic Order → 201
Get All Orders → 200
Create Order with Item → 201
Get Order by ID → 200

### Update Customer

Endpoint: PATCH /customers/{id}

Use a customer ID returned by POST /customers or GET /customers.

Request body:

{
  "notes": "Updated customer notes"
}

Expected result: 200 OK

The customer details are updated successfully.

### Deactivate Customer

Endpoint: PATCH /customers/{id}

Request body:

{
  "isActive": false
}

Expected result: 200 OK

The customer's isActive value changes to false.

### Activate Customer

Endpoint: PATCH /customers/{id}

Request body:

{
  "isActive": true
}

Expected result: 200 OK

The customer's isActive value changes back to true.

### Update Order Status

Endpoint:

PATCH /orders/{id}/status

Use:

62b3dd17-ec17-4b93-8411-4455b0cef014

Request body:

{
  "status": "CONFIRMED"
}

Expected result:

200 OK

The order status is updated from PENDING to CONFIRMED.

### Update Order Status to DISPATCHED

Endpoint:

PATCH /orders/{id}/status

Request body:

{
  "status": "DISPATCHED"
}

Expected result:

200 OK

The order status is updated successfully.

### Invalid Order Status

Endpoint:

PATCH /orders/{id}/status

Request body:

{
  "status": "INVALID"
}

Expected result:

400 Bad Request


### Order Testing Summary

Create Basic Order             → 201
Get All Orders                 → 200
Create Order with Item         → 201
Get Order by ID                → 200
Update Order Status            → 200
Invalid Order Status           → 400


15. Payment Management Testing

The Payment Management module supports creating payments, fetching
payments, preventing duplicate payments for the same order, and
updating existing payment details.

### Test Order

Order ID used for payment testing:

62b3dd17-ec17-4b93-8411-4455b0cef014

### Create Payment

Endpoint:

POST /payments

Request body:

{
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014",
  "mode": "UPI",
  "amount": 298
}

Expected result:

201 Created

The payment is associated with the selected order.

Save the payment ID returned in the response for the update and
individual payment testing.

### Duplicate Payment Validation

Create another payment for the same order:

{
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014",
  "mode": "CASH",
  "amount": 298
}

Expected result:

409 Conflict

Expected message:

Payment already exists for this order

The system allows only one payment record per order in the current
implementation.

### Invalid Payment Mode

Endpoint:

POST /payments

Request body:

{
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014",
  "mode": "CARD",
  "amount": 298
}

Expected result:

400 Bad Request

### Get All Payments

Endpoint:

GET /payments

Expected result:

200 OK

The response contains the payment records along with their
associated order details.

### Get Payment by ID

Endpoint:

GET /payments/{id}

Use the payment ID returned by POST /payments.

Expected result:

200 OK

The response contains:

- Payment details
- Order details
- Customer details
- Order items
- Product details

### Payment Not Found

Endpoint:

GET /payments/{id}

Use:

00000000-0000-0000-0000-000000000000

Expected result:

404 Payment not found

### Update Payment Mode

Endpoint:

PATCH /payments/{id}

Use the payment ID returned by POST /payments.

Request body:

{
  "mode": "CASH"
}

Expected result:

200 OK

The payment mode is updated successfully.

### Update Payment Amount and Date

Endpoint:

PATCH /payments/{id}

Request body:

{
  "amount": 300,
  "paymentDate": "2026-09-22T12:00:00.000Z"
}

Expected result:

200 OK

The payment amount and payment date are updated successfully.

### Partial Payment Update

Endpoint:

PATCH /payments/{id}

Request body:

{
  "amount": 350
}

Expected result:

200 OK

Only the specified field is updated.

Other payment fields remain unchanged.

### Invalid Payment Update

Endpoint:

PATCH /payments/{id}

Request body:

{
  "mode": "CARD"
}

Expected result:

400 Bad Request

### Payment Testing Summary

Create Payment                 → 201
Duplicate Payment              → 409
Invalid Payment Mode           → 400
Get All Payments               → 200
Get Payment by ID              → 200
Payment Not Found              → 404
Update Payment Mode            → 200
Update Payment Amount/Date     → 200
Partial Payment Update         → 200
Invalid Payment Update         → 400

16. Invoice Management Testing

The Invoice Management module supports creating invoices for orders,
preventing duplicate invoices for the same order, and fetching invoice
details along with customer, order item, product, and payment details.

### Test Order

Order ID used for invoice testing:

62b3dd17-ec17-4b93-8411-4455b0cef014

### Create Invoice

Endpoint:

POST /invoices

Request body:

{
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014"
}

Expected result:

201 Created

The invoice is created for the selected order.

The response contains:

- Invoice ID
- Invoice number
- Invoice date
- Order details
- Customer details
- Order items
- Product details
- Payment details

The generated invoice number follows the format:

INV-YYYY-XXXX

Example:

INV-2026-0001

Save the invoice ID returned in the response for individual invoice
testing.

### Duplicate Invoice Validation

Create another invoice for the same order:

{
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014"
}

Expected result:

409 Conflict

Expected message:

Invoice already exists for this order

The system allows only one invoice per order in the current
implementation.

### Get All Invoices

Endpoint:

GET /invoices

Expected result:

200 OK

The response contains the list of invoices along with their
associated order details.

### Get Invoice by ID

Endpoint:

GET /invoices/{id}

Use the invoice ID returned by POST /invoices.

Expected result:

200 OK

The response contains:

- Invoice details
- Customer details
- Order details
- Order items
- Product details
- Payment details

### Invoice Not Found

Endpoint:

GET /invoices/{id}

Use:

00000000-0000-0000-0000-000000000000

Expected result:

404 Invoice not found

### Invoice PDF Generation

Endpoint:

GET /invoices/{id}/pdf

Use the invoice ID returned by POST /invoices.

Expected result:

200 OK

Content-Type:

application/pdf

The endpoint generates a downloadable PDF invoice.

The PDF contains:

- Bhini Naturals heading
- Invoice number
- Invoice date
- Customer details
- Product details
- Variant / size
- Quantity
- Unit price
- Line total
- Grand total
- Payment mode
- Payment amount

The generated PDF filename follows the format:

invoice-INV-YYYY-XXXX.pdf

### Invalid Invoice PDF

Endpoint:

GET /invoices/{id}/pdf

Use:

00000000-0000-0000-0000-000000000000

Expected result:

404 Invoice not found

### Invoice Testing Summary

Create Invoice                 → 201
Duplicate Invoice              → 409
Get All Invoices               → 200
Get Invoice by ID              → 200
Invoice Not Found              → 404
Generate Invoice PDF           → 200
Invalid Invoice PDF ID         → 404

17. Dispatch Management Testing

The Dispatch Management module supports creating a dispatch for an
order, fetching dispatch records, updating dispatch status, and
automatically recording the dispatch date when an order is dispatched.

### Test Order

Order ID used for dispatch testing:

62b3dd17-ec17-4b93-8411-4455b0cef014

### Create Dispatch

Endpoint:

POST /dispatches

Request body:

{
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014",
  "notes": "Ready for dispatch"
}

Expected result:

201 Created

The dispatch is created with:

status: PENDING

The response contains:

- Dispatch ID
- Order ID
- Dispatch status
- Dispatch date
- Notes
- Order details
- Customer details
- Order items
- Product details
- Payment details
- Invoice details

Save the dispatch ID returned in the response for further testing.

### Duplicate Dispatch Validation

Create another dispatch for the same order:

{
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014",
  "notes": "Duplicate dispatch test"
}

Expected result:

409 Conflict

Expected message:

Dispatch already exists for this order

The system allows only one dispatch record per order in the current
implementation.

### Get All Dispatches

Endpoint:

GET /dispatches

Expected result:

200 OK

The response contains the list of dispatch records along with their
associated order details.

### Get Dispatch by ID

Endpoint:

GET /dispatches/{id}

Use the dispatch ID returned by POST /dispatches.

Expected result:

200 OK

The response contains:

- Dispatch details
- Order details
- Customer details
- Order items
- Product details
- Payment details
- Invoice details

### Update Dispatch Status to READY

Endpoint:

PATCH /dispatches/{id}/status

Request body:

{
  "status": "READY"
}

Expected result:

200 OK

The dispatch status changes from PENDING to READY.

The dispatch date remains unchanged.

### Update Dispatch Status to DISPATCHED

Endpoint:

PATCH /dispatches/{id}/status

Request body:

{
  "status": "DISPATCHED"
}

Expected result:

200 OK

The dispatch status changes to DISPATCHED.

The system automatically records the current date and time in
dispatchDate.

### Update Dispatch Status to DELIVERED

Endpoint:

PATCH /dispatches/{id}/status

Request body:

{
  "status": "DELIVERED"
}

Expected result:

200 OK

The dispatch status changes to DELIVERED.

The previously recorded dispatchDate remains available.

### Invalid Dispatch Status

Endpoint:

PATCH /dispatches/{id}/status

Request body:

{
  "status": "INVALID"
}

Expected result:

400 Bad Request

### Dispatch Not Found

Endpoint:

GET /dispatches/{id}

Use:

00000000-0000-0000-0000-000000000000

Expected result:

404 Dispatch not found

### Dispatch Testing Summary

Create Dispatch                → 201
Duplicate Dispatch             → 409
Get All Dispatches             → 200
Get Dispatch by ID             → 200
Update Status to READY         → 200
Update Status to DISPATCHED    → 200
Automatic dispatchDate         → Verified
Update Status to DELIVERED     → 200
Invalid Dispatch Status        → 400
Dispatch Not Found             → 404

18. Packaging Management Testing

The Packaging Management module supports creating packaging records for orders,
fetching packaging records, updating packaging status, and automatically
recording the packaging date when an order is packed.


### Test Order

Order ID used for packaging testing:

62b3dd17-ec17-4b93-8411-4455b0cef014


### Create Packaging

Endpoint:

POST /packagings

Request body:

{
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014",
  "notes": "Ready for final packing"
}

Expected result:

201 Created

The packaging record is created with:

status: PENDING

packagingDate: null

The response contains:

- Packaging ID
- Order ID
- Packaging status
- Packaging date
- Notes
- Order details
- Customer details
- Order items
- Product details
- Payment details
- Invoice details
- Dispatch details

Save the packaging ID returned in the response for further testing.


### Duplicate Packaging Validation

Create another packaging record for the same order:

{
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014",
  "notes": "Duplicate packaging test"
}

Expected result:

409 Conflict

Expected message:

Packaging already exists for this order

The system allows only one packaging record per order in the current
implementation.


### Get All Packaging Records

Endpoint:

GET /packagings

Expected result:

200 OK

The response contains the list of packaging records along with their
associated order details.


### Get Packaging by ID

Endpoint:

GET /packagings/{id}

Use the packaging ID returned by POST /packagings.

Expected result:

200 OK

The response contains:

- Packaging details
- Order details
- Customer details
- Order items
- Product details
- Payment details
- Invoice details
- Dispatch details


### Packaging Not Found

Endpoint:

GET /packagings/{id}

Use:

00000000-0000-0000-0000-000000000000

Expected result:

404 Packaging not found


### Update Packaging Status to PACKED

Endpoint:

PATCH /packagings/{id}/status

Request body:

{
  "status": "PACKED"
}

Expected result:

200 OK

The packaging status changes from PENDING to PACKED.

The system automatically records the current date and time in
packagingDate.


### Invalid Packaging Status

Endpoint:

PATCH /packagings/{id}/status

Request body:

{
  "status": "INVALID"
}

Expected result:

400 Bad Request


### Packaging Testing Summary

Create Packaging                  → 201
Duplicate Packaging               → 409
Get All Packaging                 → 200
Get Packaging by ID               → 200
Update Status to PACKED            → 200
Automatic packagingDate           → Verified
Invalid Packaging Status          → 400
Packaging Not Found               → 404


19. Sales Management Testing

The Sales Management module supports recording operational sales from Direct,
Website, and Farmer Market sources, with product, batch, payment status,
pending amount, and related order/stock movement details where applicable.

### Test Product

Product used for sales testing:

Product: Neem Soap
Variant / Size: 100g
Product ID:

93108a43-5d75-4a8f-a224-0ff9b721c3c8

### Test Batch

Batch used for sales testing:

Batch ID:

8e67b432-05cc-487e-9c6f-af33a401ef9a

Batch Number:

NS-2026-001-UPDATED

### Test Order

Order ID used for Direct and Website sales testing:

62b3dd17-ec17-4b93-8411-4455b0cef014

### Test Farmer Market Order

Farmer Market Order ID used for Farmer Market sales testing:

7c754561-d493-4580-b181-1e32fe7df1cd

### Create Direct Sale

Endpoint:

POST /sales

Request body:

{
  "source": "DIRECT",
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014",
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "batchId": "8e67b432-05cc-487e-9c6f-af33a401ef9a",
  "quantity": 2,
  "paymentStatus": "PAID",
  "pendingAmount": 0
}

Expected result:

201 Created

### Create Website Sale

Endpoint:

POST /sales

Request body:

{
  "source": "WEBSITE",
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014",
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "quantity": 1,
  "paymentStatus": "PAID"
}

Expected result:

201 Created

### Create Farmer Market Sale

Endpoint:

POST /sales

Request body:

{
  "source": "FARMER_MARKET",
  "farmerMarketOrderId": "7c754561-d493-4580-b181-1e32fe7df1cd",
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "batchId": "8e67b432-05cc-487e-9c6f-af33a401ef9a",
  "quantity": 3,
  "paymentStatus": "PENDING",
  "pendingAmount": 447
}

Expected result:

201 Created

### Get All Sales

Endpoint:

GET /sales

Expected result:

200 OK

The response contains sales records with related product, batch, order,
farmer market order, and stock movement details where available.

### Get Sale by ID

Endpoint:

GET /sales/{id}

Use a sale ID returned by POST /sales.

Expected result:

200 OK

### Paid Sale with Pending Amount Validation

A PAID sale cannot have a pending amount greater than 0.

Request body:

{
  "source": "DIRECT",
  "orderId": "62b3dd17-ec17-4b93-8411-4455b0cef014",
  "productId": "93108a43-5d75-4a8f-a224-0ff9b721c3c8",
  "quantity": 1,
  "paymentStatus": "PAID",
  "pendingAmount": 100
}

Expected result:

400 Bad Request

Expected message:

Pending amount must be 0 for a paid sale

### Pending Sale without Pending Amount Validation

A PENDING sale must have a pending amount greater than 0.

Expected result:

400 Bad Request

Expected message:

Pending amount is required for a pending sale

### Direct Sale without Order Validation

A DIRECT sale requires an order ID.

Expected result:

400 Bad Request

Expected message:

Order ID is required for direct or website sales

### Farmer Market Sale without Farmer Market Order Validation

A FARMER_MARKET sale requires a farmer market order ID.

Expected result:

400 Bad Request

Expected message:

Farmer market order ID is required for farmer market sales

### Invalid Product Validation

Use an invalid product UUID while creating a sale.

Expected result:

404 Product not found

### Invalid Batch Validation

Use an invalid batch UUID while creating a sale.

Expected result:

404 Batch not found

### Product / Batch Mismatch Validation

Use a valid batch belonging to a different product.

Expected result:

400 Bad Request

Expected message:

Batch does not belong to the selected product

### Invalid Stock Movement Validation

If a stock movement ID is supplied, the stock movement must exist and belong
to the selected product.

Expected result:

404 Stock movement not found

### Invalid Sale ID

Endpoint:

GET /sales/{id}

Use:

00000000-0000-0000-0000-000000000000

Expected result:

404 Sale not found

### Sales Testing Summary

Create Direct Sale                    → 201
Create Website Sale                   → 201
Create Farmer Market Sale             → 201
Get All Sales                         → 200
Get Sale by ID                        → 200
Paid Sale with Pending Amount         → 400
Pending Sale without Amount           → 400
Direct Sale without Order             → 400
Farmer Market Sale without Order      → 400
Invalid Product                       → 404
Invalid Batch                         → 404
Product / Batch Mismatch              → 400
Invalid Stock Movement                → 404
Invalid Sale ID                       → 404

### Sales Testing Status

The Sales Management endpoints were tested successfully through Swagger.
All implemented sales tests returned the expected results.

20. Reports & Exports Testing

The Reports & Exports module provides operational reports using the existing
Product, Batch, Stock Movement, Order, Payment, Sale, and Invoice data.

The current implementation provides read-only report APIs. No separate
database tables are required for these reports.

### Product Report

Endpoint:

GET /reports/products

Expected result:

200 OK

The response contains:

- Product ID
- Product name
- Variant / size
- Selling price
- Active status
- Website availability
- Created date
- Updated date

### Batch / Stock Report

Endpoint:

GET /reports/stock

Expected result:

200 OK

The response contains batch and current stock information, including:

- Batch ID
- Batch number
- Product
- Planned quantity
- Current quantity
- Expiry date
- Created date
- Updated date

### Inventory Movement Report

Endpoint:

GET /reports/inventory-movements

Expected result:

200 OK

The response contains:

- Movement ID
- Movement type
- Quantity
- Product
- Batch
- User
- Note
- Created timestamp

The report uses the existing stock movement records.

### Order Report

Endpoint:

GET /reports/orders

Expected result:

200 OK

The response contains:

- Order details
- Customer details
- Order type
- Order status
- Order items
- Product details
- Quantity
- Unit price
- Created date

### Payment Report

Endpoint:

GET /reports/payments

Expected result:

200 OK

The response contains:

- Payment details
- Order details
- Customer details
- Payment mode
- Amount
- Payment date

### Pending Payment Report

Endpoint:

GET /reports/pending-payments

Expected result:

200 OK

The report contains pending sales where:

- Payment status is PENDING
- Pending amount is greater than 0

### Invoice Report

Endpoint: GET /reports/invoices

Expected result: 200 OK

### Market Day Report

Endpoint: GET /reports/market-days/{marketDayId}

Expected result: 200 OK

The report provides the selected market day's operational information,
including market orders, order items, products, and market stock details.

### Website Orders Report

Endpoint: GET /reports/website-orders

Expected result: 200 OK

### Employee Activity Report

Endpoint: GET /reports/employee-activity

Expected result: 200 OK

### Incentive Summary Report

Endpoint: GET /reports/incentives

Expected result: 200 OK

### Gift / Sample / Damaged / Returned Report

Endpoint: GET /reports/stock-movements

Expected result: 200 OK

The report uses the existing stock movement records to show operational
movement types such as GIFT, SAMPLE, DAMAGE, and RETURN.

### CSV Exports

Tested successfully:

GET /reports/export/products/csv
GET /reports/export/stock/csv
GET /reports/export/inventory-movements/csv
GET /reports/export/orders/csv
GET /reports/export/payments/csv
GET /reports/export/sales/csv

Expected result for each: 200 OK

The downloaded CSV files were verified successfully.

### Excel Exports

Tested successfully:

GET /reports/export/products/excel
GET /reports/export/stock/excel
GET /reports/export/inventory-movements/excel
GET /reports/export/orders/excel
GET /reports/export/payments/excel
GET /reports/export/sales/excel

Expected result for each: 200 OK

The downloaded Excel files were opened and verified successfully.

### Market Day Print View

Endpoint: GET /reports/print/market-day/{marketDayId}

Test Market Day ID:
cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8

Expected result: 200 OK

Content-Type: text/html

The print-ready sheet contains market date/status, customer-wise market
orders, product, variant/size, quantity, order type/status, market stock,
batch, expiry, and quantity sent.

Browser print preview was tested successfully.

### Packing / Checking Print View

Endpoint: GET /reports/print/packing/{marketDayId}

Test Market Day ID:
cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8

Expected result: 200 OK

Content-Type: text/html

The print-ready sheet contains product, variant/size, batch, expiry,
quantity, Packed checkbox, Checked checkbox, Prepared By, and Checked By.

Browser print preview was tested successfully.

### Day-Close Print View

Endpoint: GET /reports/print/day-close/{marketDayId}

Test Market Day ID:
cdd1d4ce-d670-4cde-b6d9-89dd11dc15d8

Expected result: 200 OK

Content-Type: text/html

The Day-Close Summary contains market date/status, stock sent, sold
quantity, pending payment, remaining/mismatch, market stock details, batch,
quantity sent, Prepared By, and Checked By.

Browser print preview was tested successfully.

### Invalid Print Report Validation

Invalid Market Day ID:

00000000-0000-0000-0000-000000000000

Expected result: 404 Market day not found

The invalid Market Day validation was tested successfully.

### Reports & Exports Testing Summary

Product Report                    → 200
Batch / Stock Report              → 200
Inventory Movement Report        → 200
Order Report                      → 200
Payment Report                    → 200
Pending Payment Report            → 200
Invoice Report                    → 200
Market Day Report                 → 200
Website Orders Report             → 200
Employee Activity Report          → 200
Incentive Summary Report          → 200
Gift/Sample/Damage/Return Report  → 200

CSV Product Export                → 200
CSV Stock Export                  → 200
CSV Inventory Movement Export    → 200
CSV Order Export                  → 200
CSV Payment Export                → 200
CSV Sales Export                  → 200

Excel Product Export              → 200
Excel Stock Export                → 200
Excel Inventory Movement Export  → 200
Excel Order Export                → 200
Excel Payment Export              → 200
Excel Sales Export                → 200

Market Day Print View             → 200
Packing / Checking Print View     → 200
Day-Close Print View              → 200
Invalid Market Day Print ID       → 404

### Reports & Exports Testing Status

All implemented Reports & Exports endpoints were tested successfully through
Swagger.

CSV and Excel exports were downloaded and verified.

Print-ready Market Day, Packing/Checking, and Day-Close views were opened and
verified through browser print preview.

TypeScript compilation and ESLint checks were completed successfully.

### Current Day-Close Limitation

The current StockMovement model does not contain a direct marketDayId
relationship. Therefore, Gift, Sample, Damage, and Return movements cannot be
reconciled to one specific Market Day without additional schema linkage.

The current Day-Close print view reports the reconciliation values that can be
calculated from the existing Market Day, Market Stock, Order, and Sale
relationships. No market-day-specific movement values are inferred or
fabricated.


### Quick Demo Flow

For a short live demonstration, use this order:

1. POST /auth/login

2. Authorize using accessToken

3. GET /users/me

4. GET /products

5. GET /products/{id}

6. GET /batches

7. GET /batches/{id}

8. POST /inventory/stock-movements
   → IN 20

9. GET /batches/{id}
   → Verify currentQuantity

10. GET /inventory/stock-movements
    → Verify movement history

Validation:
Duplicate Product → 409
Duplicate Batch → 409
Invalid Product → 404
Invalid Batch Owner → 404
Negative Stock → 400

11. POST /orders
    → Create order with product item

12. GET /orders
    → Verify order list

13. GET /orders/{id}
    → Verify customer + order item + product details

14. POST /payments
    → Create payment for the order

15. GET /payments
    → Verify payment

16. PATCH /payments/{id}
    → Update payment details

17. POST /invoices
    → Create invoice

18. GET /invoices
    → Verify invoice

19. GET /invoices/{id}
    → Verify invoice + customer + order + payment details

20. GET /invoices/{id}/pdf
    → Generate and verify invoice PDF

21. POST /dispatches
    → Create dispatch

22. GET /dispatches
    → Verify dispatch

23. PATCH /dispatches/{id}/status
    → Update status to READY

24. PATCH /dispatches/{id}/status
    → Update status to DISPATCHED
    → Verify dispatchDate

25. PATCH /dispatches/{id}/status
    → Update status to DELIVERED

26. POST /packagings
    → Create packaging

27. GET /packagings
    → Verify packaging

28. PATCH /packagings/{id}/status
    → Update status to PACKED
    → Verify packagingDate

29. GET /packagings/{id}
    → Verify packaging + order + customer + product details

30. POST /sales
    → Create Direct sale

31. POST /sales
    → Create Website sale

32. POST /sales
    → Create Farmer Market sale

33. GET /sales
    → Verify sales records

34. GET /sales/{id}
    → Verify sale details

35. GET /reports/products
    → Verify product report

36. GET /reports/stock
    → Verify batch + current stock report

37. GET /reports/inventory-movements
    → Verify inventory movement report

38. GET /reports/orders
    → Verify order report

39. GET /reports/payments
    → Verify payment report

40. GET /reports/pending-payments
    → Verify pending payment report

41. GET /reports/invoices
    → Verify invoice report

42. GET /reports/market-days/{marketDayId}
    → Verify Market Day report

43. GET /reports/website-orders
    → Verify website orders report

44. GET /reports/employee-activity
    → Verify employee activity report

45. GET /reports/incentives
    → Verify incentive summary

46. GET /reports/stock-movements
    → Verify Gift/Sample/Damage/Return movements

47. GET /reports/export/products/csv
    → Download and verify CSV

48. GET /reports/export/products/excel
    → Download and verify Excel

49. GET /reports/print/market-day/{marketDayId}
    → Open Market Day print view

50. GET /reports/print/packing/{marketDayId}
    → Open Packing/Checking print view

51. GET /reports/print/day-close/{marketDayId}
    → Open Day-Close print view
