-- TASK-26: raw materials that arrive. Additive only: two new tables, nothing existing changes.

-- CreateEnum
CREATE TYPE "public"."RawMaterialUnit" AS ENUM ('KG', 'G', 'L', 'ML', 'PCS');

-- CreateTable
CREATE TABLE "public"."raw_materials" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "unit" "public"."RawMaterialUnit" NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raw_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."raw_material_receipts" (
    "id" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unit" "public"."RawMaterialUnit" NOT NULL,
    "receivedOn" DATE NOT NULL,
    "supplier" TEXT,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "raw_material_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "raw_materials_nameKey_key" ON "public"."raw_materials"("nameKey");

-- CreateIndex
CREATE INDEX "raw_materials_createdById_idx" ON "public"."raw_materials"("createdById");

-- CreateIndex
CREATE INDEX "raw_material_receipts_materialId_idx" ON "public"."raw_material_receipts"("materialId");

-- CreateIndex
CREATE INDEX "raw_material_receipts_receivedOn_idx" ON "public"."raw_material_receipts"("receivedOn");

-- CreateIndex
CREATE INDEX "raw_material_receipts_createdById_idx" ON "public"."raw_material_receipts"("createdById");

-- AddForeignKey
ALTER TABLE "public"."raw_materials" ADD CONSTRAINT "raw_materials_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."raw_material_receipts" ADD CONSTRAINT "raw_material_receipts_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "public"."raw_materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."raw_material_receipts" ADD CONSTRAINT "raw_material_receipts_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
