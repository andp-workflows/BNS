-- CreateTable
CREATE TABLE "public"."batch_productions" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "manufacturedQuantity" DECIMAL(10,2) NOT NULL,
    "packedQuantity" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "batch_productions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "batch_productions_batchId_idx" ON "public"."batch_productions"("batchId");

-- AddForeignKey
ALTER TABLE "public"."batch_productions" ADD CONSTRAINT "batch_productions_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "public"."batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
