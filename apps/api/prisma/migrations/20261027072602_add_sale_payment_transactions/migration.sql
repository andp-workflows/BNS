-- CreateTable
CREATE TABLE "public"."sale_payment_transactions" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "mode" "public"."PaymentMode" NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sale_payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sale_payment_transactions_saleId_idx" ON "public"."sale_payment_transactions"("saleId");

-- CreateIndex
CREATE INDEX "sale_payment_transactions_paymentDate_idx" ON "public"."sale_payment_transactions"("paymentDate");

-- CreateIndex
CREATE INDEX "sale_payment_transactions_mode_idx" ON "public"."sale_payment_transactions"("mode");

-- AddForeignKey
ALTER TABLE "public"."sale_payment_transactions" ADD CONSTRAINT "sale_payment_transactions_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "public"."sales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
