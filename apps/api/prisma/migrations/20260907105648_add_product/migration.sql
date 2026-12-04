-- CreateTable
CREATE TABLE "public"."products" (
    "id" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "variantOrSize" TEXT NOT NULL,
    "sellingPrice" DECIMAL(10,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isWebsiteAvailable" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "products_productName_variantOrSize_key" ON "public"."products"("productName", "variantOrSize");
