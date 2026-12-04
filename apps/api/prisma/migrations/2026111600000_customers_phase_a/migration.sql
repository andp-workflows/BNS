-- CreateEnum
CREATE TYPE "public"."HistoricalImportStatus" AS ENUM ('IMPORT_PREVIEW', 'COMMITTED');

-- CreateEnum
CREATE TYPE "public"."HistoricalPaymentMode" AS ENUM ('CASH', 'UPI', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "public"."HistoricalPaymentStatus" AS ENUM ('PAID', 'PENDING', 'UNKNOWN');

-- AlterTable
ALTER TABLE "public"."customers" ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "mergedIntoId" TEXT,
ADD COLUMN     "phoneNormalized" TEXT,
ADD COLUMN     "updatedById" TEXT;

-- AlterTable
ALTER TABLE "public"."farmer_market_orders" ADD COLUMN     "customerId" TEXT;

-- AlterTable
ALTER TABLE "public"."stock_movements" ADD COLUMN     "customerId" TEXT;

-- CreateTable
CREATE TABLE "public"."historical_imports" (
    "id" TEXT NOT NULL,
    "sourceFile" TEXT NOT NULL,
    "sourceSha256" TEXT NOT NULL,
    "marketName" TEXT NOT NULL,
    "marketDate" TIMESTAMP(3) NOT NULL,
    "status" "public"."HistoricalImportStatus" NOT NULL,
    "rowCount" INTEGER NOT NULL,
    "importedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historical_imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."historical_orders" (
    "id" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "customerId" TEXT,
    "sourceRef" TEXT NOT NULL,
    "marketName" TEXT NOT NULL,
    "marketDate" TIMESTAMP(3) NOT NULL,
    "pickUpPoint" TEXT,
    "rawCustomerName" TEXT,
    "rawPhone" TEXT,
    "totalAmount" DECIMAL(10,2) NOT NULL,
    "paymentRaw" TEXT,
    "paymentMode" "public"."HistoricalPaymentMode" NOT NULL,
    "paymentStatus" "public"."HistoricalPaymentStatus" NOT NULL,
    "totalMismatch" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historical_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."historical_order_lines" (
    "id" TEXT NOT NULL,
    "historicalOrderId" TEXT NOT NULL,
    "rawProductLabel" TEXT NOT NULL,
    "parsedFamily" TEXT NOT NULL,
    "parsedSize" TEXT,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "lineTotal" DECIMAL(10,2) NOT NULL,
    "productId" TEXT,

    CONSTRAINT "historical_order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "historical_imports_sourceSha256_key" ON "public"."historical_imports"("sourceSha256");

-- CreateIndex
CREATE UNIQUE INDEX "historical_orders_sourceRef_key" ON "public"."historical_orders"("sourceRef");

-- CreateIndex
CREATE INDEX "historical_orders_importId_idx" ON "public"."historical_orders"("importId");

-- CreateIndex
CREATE INDEX "historical_orders_customerId_idx" ON "public"."historical_orders"("customerId");

-- CreateIndex
CREATE INDEX "historical_orders_marketDate_idx" ON "public"."historical_orders"("marketDate");

-- CreateIndex
CREATE INDEX "historical_order_lines_historicalOrderId_idx" ON "public"."historical_order_lines"("historicalOrderId");

-- CreateIndex
CREATE INDEX "historical_order_lines_productId_idx" ON "public"."historical_order_lines"("productId");

-- CreateIndex
CREATE INDEX "customers_phoneNormalized_idx" ON "public"."customers"("phoneNormalized");

-- CreateIndex
CREATE INDEX "customers_mergedIntoId_idx" ON "public"."customers"("mergedIntoId");

-- CreateIndex
CREATE INDEX "farmer_market_orders_customerId_idx" ON "public"."farmer_market_orders"("customerId");

-- CreateIndex
CREATE INDEX "stock_movements_customerId_idx" ON "public"."stock_movements"("customerId");

-- AddForeignKey
ALTER TABLE "public"."customers" ADD CONSTRAINT "customers_mergedIntoId_fkey" FOREIGN KEY ("mergedIntoId") REFERENCES "public"."customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."historical_orders" ADD CONSTRAINT "historical_orders_importId_fkey" FOREIGN KEY ("importId") REFERENCES "public"."historical_imports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."historical_orders" ADD CONSTRAINT "historical_orders_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."historical_order_lines" ADD CONSTRAINT "historical_order_lines_historicalOrderId_fkey" FOREIGN KEY ("historicalOrderId") REFERENCES "public"."historical_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."historical_order_lines" ADD CONSTRAINT "historical_order_lines_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."farmer_market_orders" ADD CONSTRAINT "farmer_market_orders_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill phoneNormalized (same rule as src/customers/phone.ts):
-- strip non-digits; 12 digits starting 91 -> last 10; 11 digits starting 0 -> last 10;
-- valid only if 10 digits starting 6-9. Phone is NOT unique (shared family phones),
-- so every row is backfilled and duplicates cannot make this migration fail.
UPDATE "public"."customers" AS c
SET "phoneNormalized" = n.normalized
FROM (
  SELECT
    id,
    CASE
      WHEN length(digits) = 12 AND left(digits, 2) = '91' THEN right(digits, 10)
      WHEN length(digits) = 11 AND left(digits, 1) = '0' THEN right(digits, 10)
      ELSE digits
    END AS normalized
  FROM (
    SELECT id, regexp_replace(coalesce("phone", ''), '[^0-9]', '', 'g') AS digits
    FROM "public"."customers"
  ) d
) n
WHERE c.id = n.id
  AND n.normalized ~ '^[6-9][0-9]{9}$';
