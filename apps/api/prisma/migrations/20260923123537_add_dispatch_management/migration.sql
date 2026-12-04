-- CreateEnum
CREATE TYPE "public"."DispatchStatus" AS ENUM ('PENDING', 'READY', 'DISPATCHED', 'DELIVERED');

-- CreateTable
CREATE TABLE "public"."dispatches" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "status" "public"."DispatchStatus" NOT NULL DEFAULT 'PENDING',
    "dispatchDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dispatches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dispatches_orderId_key" ON "public"."dispatches"("orderId");

-- CreateIndex
CREATE INDEX "dispatches_status_idx" ON "public"."dispatches"("status");

-- CreateIndex
CREATE INDEX "dispatches_dispatchDate_idx" ON "public"."dispatches"("dispatchDate");

-- AddForeignKey
ALTER TABLE "public"."dispatches" ADD CONSTRAINT "dispatches_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "public"."orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
