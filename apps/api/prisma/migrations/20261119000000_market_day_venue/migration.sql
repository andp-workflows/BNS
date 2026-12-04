-- F1: a market day is unique per date AND venue (several markets can run on one date).
-- Existing rows are backfilled with venue 'Unspecified'; new days must send a venue.
ALTER TABLE "public"."market_days" ADD COLUMN "venue" TEXT NOT NULL DEFAULT 'Unspecified';
ALTER TABLE "public"."market_days" ALTER COLUMN "venue" DROP DEFAULT;

-- DropIndex
DROP INDEX "public"."market_days_marketDate_key";

-- CreateIndex
CREATE UNIQUE INDEX "market_days_marketDate_venue_key" ON "public"."market_days"("marketDate", "venue");
