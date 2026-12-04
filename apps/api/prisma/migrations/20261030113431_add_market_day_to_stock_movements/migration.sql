-- AlterTable
ALTER TABLE "public"."stock_movements" ADD COLUMN     "marketDayId" TEXT;

-- CreateIndex
CREATE INDEX "stock_movements_marketDayId_idx" ON "public"."stock_movements"("marketDayId");

-- AddForeignKey
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_marketDayId_fkey" FOREIGN KEY ("marketDayId") REFERENCES "public"."market_days"("id") ON DELETE SET NULL ON UPDATE CASCADE;
