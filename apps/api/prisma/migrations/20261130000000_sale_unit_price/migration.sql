-- TASK-21 WP-C: store the unit price on every sale line and market order line (additive, nullable).
ALTER TABLE "sales" ADD COLUMN "unitPrice" DECIMAL(10,2);
ALTER TABLE "farmer_market_order_items" ADD COLUMN "unitPrice" DECIMAL(10,2);

-- Backfill. Order-linked sales (DIRECT, WEBSITE) take the price their order item kept (exact).
UPDATE "sales" s
SET "unitPrice" = oi."unitPrice"
FROM (
  SELECT "orderId", "productId", MIN("unitPrice") AS "unitPrice"
  FROM "order_items"
  GROUP BY "orderId", "productId"
) oi
WHERE s."unitPrice" IS NULL AND s."orderId" = oi."orderId" AND s."productId" = oi."productId";

-- Market sales and market order lines never stored a price: the product's price at migration time
-- is the best value there is (D90, "Historical market lines backfilled with the price at migration time").
UPDATE "sales" s
SET "unitPrice" = p."sellingPrice"
FROM "products" p
WHERE s."unitPrice" IS NULL AND s."productId" = p."id";

UPDATE "farmer_market_order_items" i
SET "unitPrice" = p."sellingPrice"
FROM "products" p
WHERE i."unitPrice" IS NULL AND i."productId" = p."id";
