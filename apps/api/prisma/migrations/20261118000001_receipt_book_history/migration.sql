-- CreateEnum
CREATE TYPE "public"."HistoricalSourceType" AS ENUM ('MARKET_SHEET', 'RECEIPT_BOOK');

-- AlterTable
ALTER TABLE "public"."historical_orders" ADD COLUMN     "channel" TEXT,
ADD COLUMN     "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "giftNote" TEXT,
ADD COLUMN     "receiptNo" TEXT,
ADD COLUMN     "sourceType" "public"."HistoricalSourceType" NOT NULL DEFAULT 'MARKET_SHEET';

-- CreateIndex
CREATE INDEX "historical_orders_sourceType_receiptNo_idx" ON "public"."historical_orders"("sourceType", "receiptNo");

