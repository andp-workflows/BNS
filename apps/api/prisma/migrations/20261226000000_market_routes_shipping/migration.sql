-- CreateEnum
CREATE TYPE "public"."MarketCrate" AS ENUM ('ORDER', 'EXTRA');

-- AlterEnum
ALTER TYPE "public"."PaymentMode" ADD VALUE 'BANK_TRANSFER';

-- AlterTable
ALTER TABLE "public"."customers" ADD COLUMN     "paysAfterDelivery" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "public"."stock_movements" ADD COLUMN     "marketRouteId" TEXT;

-- AlterTable
ALTER TABLE "public"."farmer_market_orders" ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "handedOverAt" TIMESTAMP(3),
ADD COLUMN     "handedOverById" TEXT,
ADD COLUMN     "importKey" TEXT,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "pickupPointId" TEXT,
ADD COLUMN     "routeId" TEXT;

-- AlterTable
ALTER TABLE "public"."market_stocks" ADD COLUMN     "crate" "public"."MarketCrate" NOT NULL DEFAULT 'EXTRA',
ADD COLUMN     "openingQuantity" DECIMAL(10,2),
ADD COLUMN     "routeId" TEXT;

-- AlterTable
ALTER TABLE "public"."orders" ADD COLUMN     "shippingCharge" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "public"."payments" ADD COLUMN     "pendingAmount" DECIMAL(10,2),
ADD COLUMN     "pendingMode" "public"."PaymentMode",
ADD COLUMN     "reference" TEXT;

-- AlterTable
ALTER TABLE "public"."sales" ADD COLUMN     "pendingMode" "public"."PaymentMode";

-- CreateTable
CREATE TABLE "public"."market_routes" (
    "id" TEXT NOT NULL,
    "marketDayId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "closeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "market_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."market_pickup_points" (
    "id" TEXT NOT NULL,
    "marketDayId" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "pickupTime" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "market_pickup_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."market_products" (
    "id" TEXT NOT NULL,
    "marketDayId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "cap" DECIMAL(10,2),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_products_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "market_routes_marketDayId_name_key" ON "public"."market_routes"("marketDayId", "name");

-- CreateIndex
CREATE INDEX "market_pickup_points_routeId_idx" ON "public"."market_pickup_points"("routeId");

-- CreateIndex
CREATE UNIQUE INDEX "market_pickup_points_marketDayId_name_key" ON "public"."market_pickup_points"("marketDayId", "name");

-- CreateIndex
CREATE INDEX "market_products_productId_idx" ON "public"."market_products"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "market_products_marketDayId_productId_key" ON "public"."market_products"("marketDayId", "productId");

-- CreateIndex
CREATE INDEX "stock_movements_marketRouteId_idx" ON "public"."stock_movements"("marketRouteId");

-- CreateIndex
CREATE INDEX "farmer_market_orders_pickupPointId_idx" ON "public"."farmer_market_orders"("pickupPointId");

-- CreateIndex
CREATE INDEX "farmer_market_orders_routeId_idx" ON "public"."farmer_market_orders"("routeId");

-- CreateIndex
CREATE UNIQUE INDEX "farmer_market_orders_marketDayId_importKey_key" ON "public"."farmer_market_orders"("marketDayId", "importKey");

-- CreateIndex
CREATE INDEX "market_stocks_routeId_idx" ON "public"."market_stocks"("routeId");

-- AddForeignKey
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_marketRouteId_fkey" FOREIGN KEY ("marketRouteId") REFERENCES "public"."market_routes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."market_routes" ADD CONSTRAINT "market_routes_marketDayId_fkey" FOREIGN KEY ("marketDayId") REFERENCES "public"."market_days"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."market_pickup_points" ADD CONSTRAINT "market_pickup_points_marketDayId_fkey" FOREIGN KEY ("marketDayId") REFERENCES "public"."market_days"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."market_pickup_points" ADD CONSTRAINT "market_pickup_points_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "public"."market_routes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."market_products" ADD CONSTRAINT "market_products_marketDayId_fkey" FOREIGN KEY ("marketDayId") REFERENCES "public"."market_days"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."market_products" ADD CONSTRAINT "market_products_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."farmer_market_orders" ADD CONSTRAINT "farmer_market_orders_pickupPointId_fkey" FOREIGN KEY ("pickupPointId") REFERENCES "public"."market_pickup_points"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."farmer_market_orders" ADD CONSTRAINT "farmer_market_orders_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "public"."market_routes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."market_stocks" ADD CONSTRAINT "market_stocks_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "public"."market_routes"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- TASK-27 backfill (additive): every existing market day gets one car and one pickup point
-- (its venue), and what was already recorded for the day belongs to that car.
INSERT INTO "public"."market_routes" ("id", "marketDayId", "name", "sortOrder", "closedAt", "updatedAt")
SELECT gen_random_uuid()::text, d."id", 'Car 1', 0, CASE WHEN d."status" = 'CLOSED' THEN d."updatedAt" END, now()
FROM "public"."market_days" d;

INSERT INTO "public"."market_pickup_points" ("id", "marketDayId", "routeId", "name", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, d."id", r."id", d."venue", 0, now()
FROM "public"."market_days" d JOIN "public"."market_routes" r ON r."marketDayId" = d."id";

UPDATE "public"."market_stocks" s SET "routeId" = r."id"
FROM "public"."market_routes" r WHERE r."marketDayId" = s."marketDayId";

UPDATE "public"."stock_movements" m SET "marketRouteId" = r."id"
FROM "public"."market_routes" r WHERE r."marketDayId" = m."marketDayId";

UPDATE "public"."farmer_market_orders" o SET "routeId" = p."routeId", "pickupPointId" = p."id"
FROM "public"."market_pickup_points" p WHERE p."marketDayId" = o."marketDayId";
