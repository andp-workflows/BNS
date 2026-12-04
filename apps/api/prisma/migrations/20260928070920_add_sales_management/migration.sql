-- CreateEnum
CREATE TYPE "public"."SaleSource" AS ENUM ('WEBSITE', 'DIRECT', 'FARMER_MARKET');

-- CreateEnum
CREATE TYPE "public"."SalePaymentStatus" AS ENUM ('PAID', 'PENDING');

-- CreateTable
CREATE TABLE "public"."sales" (
    "id" TEXT NOT NULL,
    "source" "public"."SaleSource" NOT NULL,
    "orderId" TEXT,
    "farmerMarketOrderId" TEXT,
    "productId" TEXT NOT NULL,
    "batchId" TEXT,
    "quantity" DECIMAL(10,2) NOT NULL,
    "paymentStatus" "public"."SalePaymentStatus" NOT NULL DEFAULT 'PAID',
    "pendingAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "stockMovementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sales_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sales_stockMovementId_key" ON "public"."sales"("stockMovementId");

-- CreateIndex
CREATE INDEX "sales_source_idx" ON "public"."sales"("source");

-- CreateIndex
CREATE INDEX "sales_orderId_idx" ON "public"."sales"("orderId");

-- CreateIndex
CREATE INDEX "sales_farmerMarketOrderId_idx" ON "public"."sales"("farmerMarketOrderId");

-- CreateIndex
CREATE INDEX "sales_productId_idx" ON "public"."sales"("productId");

-- CreateIndex
CREATE INDEX "sales_batchId_idx" ON "public"."sales"("batchId");

-- CreateIndex
CREATE INDEX "sales_paymentStatus_idx" ON "public"."sales"("paymentStatus");

-- AddForeignKey
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_farmerMarketOrderId_fkey" FOREIGN KEY ("farmerMarketOrderId") REFERENCES "public"."farmer_market_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "public"."batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."sales" ADD CONSTRAINT "sales_stockMovementId_fkey" FOREIGN KEY ("stockMovementId") REFERENCES "public"."stock_movements"("id") ON DELETE SET NULL ON UPDATE CASCADE;
