-- TASK-21 WP-C rehearsal data at migration 24 (synthetic only).
INSERT INTO "users" ("id","fullName","email","password","role","updatedAt") VALUES
 ('00000000-0000-0000-0000-0000000000a1','Rehearsal Owner','rehearsal-owner@example.com','x','ADMIN',now());
INSERT INTO "products" ("id","sku","normalizedKey","productName","variantOrSize","sellingPrice","updatedAt") VALUES
 ('00000000-0000-0000-0000-0000000000b1','TEST-REH-OIL','test reh oil|100 ml','Test Reh Oil','100 ml',200,now()),
 ('00000000-0000-0000-0000-0000000000b2','TEST-REH-SOAP','test reh soap|75 g','Test Reh Soap','75 g',80,now());
INSERT INTO "customers" ("id","customerName","updatedAt") VALUES
 ('00000000-0000-0000-0000-0000000000c1','Synthetic Rehearsal',now());
INSERT INTO "market_days" ("id","marketDate","venue","updatedAt") VALUES
 ('00000000-0000-0000-0000-0000000000d1','2026-10-04','Synthetic Venue',now());
INSERT INTO "farmer_market_orders" ("id","marketDayId","userId","orderType","customerName","updatedAt") VALUES
 ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000a1','WALK_IN','Walk-in',now()),
 ('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000a1','PRE_ORDER','Synthetic Pre',now());
INSERT INTO "farmer_market_order_items" ("id","orderId","productId","quantity") VALUES
 ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000b1',3),
 ('00000000-0000-0000-0000-0000000000f2','00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-0000000000b2',2);
INSERT INTO "orders" ("id","customerId","orderType","updatedAt") VALUES
 ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000c1','DIRECT',now());
-- the order kept an older price (150) than today's product price (200)
INSERT INTO "order_items" ("id","orderId","productId","quantity","unitPrice") VALUES
 ('00000000-0000-0000-0000-000000000111','00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000b1',2,150);
INSERT INTO "sales" ("id","source","farmerMarketOrderId","productId","quantity","paymentStatus","pendingAmount","updatedAt") VALUES
 ('00000000-0000-0000-0000-000000000201','FARMER_MARKET','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000b1',3,'PENDING',600,now());
INSERT INTO "sales" ("id","source","orderId","productId","quantity","paymentStatus","pendingAmount","updatedAt") VALUES
 ('00000000-0000-0000-0000-000000000202','DIRECT','00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000b1',2,'PAID',0,now());
