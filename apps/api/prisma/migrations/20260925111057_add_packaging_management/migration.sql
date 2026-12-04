-- CreateEnum
CREATE TYPE "public"."PackagingStatus" AS ENUM ('PENDING', 'PACKED');

-- CreateTable
CREATE TABLE "public"."packagings" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "status" "public"."PackagingStatus" NOT NULL DEFAULT 'PENDING',
    "packagingDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "packagings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "packagings_orderId_key" ON "public"."packagings"("orderId");

-- CreateIndex
CREATE INDEX "packagings_status_idx" ON "public"."packagings"("status");

-- CreateIndex
CREATE INDEX "packagings_packagingDate_idx" ON "public"."packagings"("packagingDate");

-- AddForeignKey
ALTER TABLE "public"."packagings" ADD CONSTRAINT "packagings_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
