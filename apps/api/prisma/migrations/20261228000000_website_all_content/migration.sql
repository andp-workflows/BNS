-- TASK-30 §1b: the Owner manages every piece of website content. Additive only: one new table, new
-- nullable or defaulted columns. New sections (hero, carousel, …) need no rows: the API fills in defaults.

-- AlterTable
ALTER TABLE "products" ADD COLUMN "howToUse" TEXT,
ADD COLUMN "ingredients" TEXT;

-- AlterTable
ALTER TABLE "founders" ADD COLUMN "morePhotoIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "product_photos" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "alt" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_photos_productId_sortOrder_idx" ON "product_photos"("productId", "sortOrder");

-- CreateIndex
CREATE INDEX "product_photos_mediaId_idx" ON "product_photos"("mediaId");

-- AddForeignKey
ALTER TABLE "product_photos" ADD CONSTRAINT "product_photos_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_photos" ADD CONSTRAINT "product_photos_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
