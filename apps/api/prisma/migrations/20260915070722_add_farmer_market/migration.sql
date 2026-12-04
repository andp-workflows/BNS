-- CreateEnum
CREATE TYPE "public"."MarketDayStatus" AS ENUM ('DRAFT', 'LOCKED', 'CLOSED');

-- CreateEnum
CREATE TYPE "public"."FarmerMarketOrderType" AS ENUM ('PRE_ORDER', 'WALK_IN');

-- CreateEnum
CREATE TYPE "public"."FarmerMarketMovementType" AS ENUM ('SOLD', 'PENDING_PAYMENT', 'GIFT', 'SAMPLE', 'DAMAGED', 'RETURNED');

-- CreateEnum
CREATE TYPE "public"."FarmerMarketOrderStatus" AS ENUM ('OPEN', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "public"."market_days" (
    "id" TEXT NOT NULL,
    "marketDate" TIMESTAMP(3) NOT NULL,
    "status" "public"."MarketDayStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "market_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."farmer_market_orders" (
    "id" TEXT NOT NULL,
    "marketDayId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orderType" "public"."FarmerMarketOrderType" NOT NULL,
    "customerName" TEXT,
    "customerPhone" TEXT,
    "status" "public"."FarmerMarketOrderStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farmer_market_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."farmer_market_order_items" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "farmer_market_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."market_stocks" (
    "id" TEXT NOT NULL,
    "marketDayId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "quantitySent" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "market_stocks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "market_days_marketDate_key" ON "public"."market_days"("marketDate");

-- CreateIndex
CREATE INDEX "farmer_market_orders_marketDayId_idx" ON "public"."farmer_market_orders"("marketDayId");

-- CreateIndex
CREATE INDEX "farmer_market_orders_userId_idx" ON "public"."farmer_market_orders"("userId");

-- CreateIndex
CREATE INDEX "farmer_market_order_items_orderId_idx" ON "public"."farmer_market_order_items"("orderId");

-- CreateIndex
CREATE INDEX "farmer_market_order_items_productId_idx" ON "public"."farmer_market_order_items"("productId");

-- CreateIndex
CREATE INDEX "market_stocks_marketDayId_idx" ON "public"."market_stocks"("marketDayId");

-- CreateIndex
CREATE INDEX "market_stocks_productId_idx" ON "public"."market_stocks"("productId");

-- CreateIndex
CREATE INDEX "market_stocks_batchId_idx" ON "public"."market_stocks"("batchId");

-- AddForeignKey
ALTER TABLE "public"."farmer_market_orders" ADD CONSTRAINT "farmer_market_orders_marketDayId_fkey" FOREIGN KEY ("marketDayId") REFERENCES "public"."market_days"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."farmer_market_orders" ADD CONSTRAINT "farmer_market_orders_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."farmer_market_order_items" ADD CONSTRAINT "farmer_market_order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."farmer_market_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."farmer_market_order_items" ADD CONSTRAINT "farmer_market_order_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."market_stocks" ADD CONSTRAINT "market_stocks_marketDayId_fkey" FOREIGN KEY ("marketDayId") REFERENCES "public"."market_days"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."market_stocks" ADD CONSTRAINT "market_stocks_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."market_stocks" ADD CONSTRAINT "market_stocks_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "public"."batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
