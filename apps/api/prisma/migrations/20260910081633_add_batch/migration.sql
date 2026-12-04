-- CreateTable
CREATE TABLE "public"."batches" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "batchNumber" TEXT NOT NULL,
    "expiryDate" TIMESTAMP(3) NOT NULL,
    "plannedQuantity" DECIMAL(10,2) NOT NULL,
    "currentQuantity" DECIMAL(10,2) NOT NULL,
    "batchOwnerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "batches_batchNumber_key" ON "public"."batches"("batchNumber");

-- CreateIndex
CREATE INDEX "batches_productId_idx" ON "public"."batches"("productId");

-- CreateIndex
CREATE INDEX "batches_batchOwnerId_idx" ON "public"."batches"("batchOwnerId");

-- AddForeignKey
ALTER TABLE "public"."batches" ADD CONSTRAINT "batches_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."batches" ADD CONSTRAINT "batches_batchOwnerId_fkey" FOREIGN KEY ("batchOwnerId") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
