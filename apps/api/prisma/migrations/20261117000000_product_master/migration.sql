-- CreateEnum
CREATE TYPE "public"."PackUnit" AS ENUM ('G', 'ML', 'PCS');

-- CreateEnum
CREATE TYPE "public"."ProductApproval" AS ENUM ('PROVISIONAL', 'APPROVED');

-- AlterTable: add columns nullable first so existing rows can be backfilled
ALTER TABLE "public"."products" ADD COLUMN     "approvalStatus" "public"."ProductApproval" NOT NULL DEFAULT 'PROVISIONAL',
ADD COLUMN     "category" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "normalizedKey" TEXT,
ADD COLUMN     "packWeightUnit" "public"."PackUnit",
ADD COLUMN     "packWeightValue" DECIMAL(10,2),
ADD COLUMN     "sku" TEXT;

-- Backfill existing rows (same rule as src/products/product-key.ts).
UPDATE "public"."products"
SET
  "sku" = 'LEGACY-' || upper(left("id", 8)),
  "normalizedKey" = lower(regexp_replace(trim("productName"), '\s+', ' ', 'g'))
    || '|' || lower(regexp_replace("variantOrSize", '\s+', '', 'g'));

-- De-duplicate before the unique indexes: every row except the oldest of each
-- collision gets '#' || id appended, so this migration cannot fail on old data.
WITH ranked AS (
  SELECT "id",
         ROW_NUMBER() OVER (PARTITION BY "sku" ORDER BY "createdAt", "id") AS rn
  FROM "public"."products"
)
UPDATE "public"."products" p
SET "sku" = p."sku" || '#' || p."id"
FROM ranked r
WHERE p."id" = r."id" AND r.rn > 1;

WITH ranked AS (
  SELECT "id",
         ROW_NUMBER() OVER (PARTITION BY "normalizedKey" ORDER BY "createdAt", "id") AS rn
  FROM "public"."products"
)
UPDATE "public"."products" p
SET "normalizedKey" = p."normalizedKey" || '#' || p."id"
FROM ranked r
WHERE p."id" = r."id" AND r.rn > 1;

ALTER TABLE "public"."products" ALTER COLUMN "sku" SET NOT NULL;
ALTER TABLE "public"."products" ALTER COLUMN "normalizedKey" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_key" ON "public"."products"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "products_normalizedKey_key" ON "public"."products"("normalizedKey");
