-- CreateTable
CREATE TABLE "public"."raw_material_references" (
    "id" TEXT NOT NULL,
    "batchId" TEXT,
    "bulkBatchId" TEXT,
    "materialName" TEXT NOT NULL,
    "quantity" DECIMAL(12,2),
    "unit" TEXT,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raw_material_references_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "raw_material_references_batchId_idx" ON "public"."raw_material_references"("batchId");

-- CreateIndex
CREATE INDEX "raw_material_references_bulkBatchId_idx" ON "public"."raw_material_references"("bulkBatchId");

-- CreateIndex
CREATE INDEX "raw_material_references_createdById_idx" ON "public"."raw_material_references"("createdById");

-- AddForeignKey
ALTER TABLE "public"."raw_material_references" ADD CONSTRAINT "raw_material_references_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "public"."batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."raw_material_references" ADD CONSTRAINT "raw_material_references_bulkBatchId_fkey" FOREIGN KEY ("bulkBatchId") REFERENCES "public"."bulk_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."raw_material_references" ADD CONSTRAINT "raw_material_references_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
