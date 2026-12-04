-- AlterTable
ALTER TABLE "public"."batches" ADD COLUMN     "bulkBatchId" TEXT;

-- CreateTable
CREATE TABLE "public"."bulk_batches" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "formulationName" TEXT NOT NULL,
    "unit" "public"."PackUnit" NOT NULL,
    "manufacturedQuantity" DECIMAL(12,2) NOT NULL,
    "packedQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "wastedQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "manufacturedAt" TIMESTAMP(3) NOT NULL,
    "expiryDate" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bulk_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."packing_runs" (
    "id" TEXT NOT NULL,
    "bulkBatchId" TEXT NOT NULL,
    "packedById" TEXT NOT NULL,
    "packedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "packing_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."packing_run_lines" (
    "id" TEXT NOT NULL,
    "packingRunId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "units" DECIMAL(10,2) NOT NULL,
    "packWeightValue" DECIMAL(10,2) NOT NULL,
    "bulkConsumed" DECIMAL(12,2) NOT NULL,
    "stockMovementId" TEXT NOT NULL,

    CONSTRAINT "packing_run_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."bulk_wastages" (
    "id" TEXT NOT NULL,
    "bulkBatchId" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bulk_wastages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bulk_batches_code_key" ON "public"."bulk_batches"("code");

-- CreateIndex
CREATE INDEX "bulk_batches_createdById_idx" ON "public"."bulk_batches"("createdById");

-- CreateIndex
CREATE INDEX "packing_runs_bulkBatchId_idx" ON "public"."packing_runs"("bulkBatchId");

-- CreateIndex
CREATE INDEX "packing_runs_packedById_idx" ON "public"."packing_runs"("packedById");

-- CreateIndex
CREATE UNIQUE INDEX "packing_run_lines_stockMovementId_key" ON "public"."packing_run_lines"("stockMovementId");

-- CreateIndex
CREATE INDEX "packing_run_lines_packingRunId_idx" ON "public"."packing_run_lines"("packingRunId");

-- CreateIndex
CREATE INDEX "packing_run_lines_productId_idx" ON "public"."packing_run_lines"("productId");

-- CreateIndex
CREATE INDEX "packing_run_lines_batchId_idx" ON "public"."packing_run_lines"("batchId");

-- CreateIndex
CREATE INDEX "bulk_wastages_bulkBatchId_idx" ON "public"."bulk_wastages"("bulkBatchId");

-- CreateIndex
CREATE INDEX "batches_bulkBatchId_idx" ON "public"."batches"("bulkBatchId");

-- CreateIndex
CREATE UNIQUE INDEX "batches_bulkBatchId_productId_key" ON "public"."batches"("bulkBatchId", "productId");

-- AddForeignKey
ALTER TABLE "public"."batches" ADD CONSTRAINT "batches_bulkBatchId_fkey" FOREIGN KEY ("bulkBatchId") REFERENCES "public"."bulk_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."bulk_batches" ADD CONSTRAINT "bulk_batches_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."packing_runs" ADD CONSTRAINT "packing_runs_bulkBatchId_fkey" FOREIGN KEY ("bulkBatchId") REFERENCES "public"."bulk_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."packing_runs" ADD CONSTRAINT "packing_runs_packedById_fkey" FOREIGN KEY ("packedById") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."packing_run_lines" ADD CONSTRAINT "packing_run_lines_packingRunId_fkey" FOREIGN KEY ("packingRunId") REFERENCES "public"."packing_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."packing_run_lines" ADD CONSTRAINT "packing_run_lines_productId_fkey" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."packing_run_lines" ADD CONSTRAINT "packing_run_lines_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "public"."batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."packing_run_lines" ADD CONSTRAINT "packing_run_lines_stockMovementId_fkey" FOREIGN KEY ("stockMovementId") REFERENCES "public"."stock_movements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."bulk_wastages" ADD CONSTRAINT "bulk_wastages_bulkBatchId_fkey" FOREIGN KEY ("bulkBatchId") REFERENCES "public"."bulk_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."bulk_wastages" ADD CONSTRAINT "bulk_wastages_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

