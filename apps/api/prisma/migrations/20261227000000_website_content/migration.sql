-- TASK-23: website content managed by the Owner in OPS (Settings -> Website). Additive only.
-- Images live in PostgreSQL for now (D95); the rows below copy today's shop.config.ts placeholders,
-- so the website looks the same on first run.

-- CreateTable
CREATE TABLE "site_content" (
    "section" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_content_pkey" PRIMARY KEY ("section")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "sha256" TEXT NOT NULL,
    "alt" TEXT NOT NULL DEFAULT '',
    "caption" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "founders" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "bio" TEXT NOT NULL,
    "quote" TEXT,
    "photoId" TEXT,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "founders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gallery_images" (
    "id" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "caption" TEXT NOT NULL DEFAULT '',
    "alt" TEXT NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gallery_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "productId" TEXT,
    "stars" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "reviewedOn" DATE NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'Direct',
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faqs" (
    "id" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "faqs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "media_assets_sha256_idx" ON "media_assets"("sha256");

-- CreateIndex
CREATE INDEX "founders_sortOrder_idx" ON "founders"("sortOrder");

-- CreateIndex
CREATE INDEX "gallery_images_sortOrder_idx" ON "gallery_images"("sortOrder");

-- CreateIndex
CREATE INDEX "reviews_visible_reviewedOn_idx" ON "reviews"("visible", "reviewedOn");

-- CreateIndex
CREATE INDEX "reviews_productId_idx" ON "reviews"("productId");

-- CreateIndex
CREATE INDEX "faqs_sortOrder_idx" ON "faqs"("sortOrder");

-- AddForeignKey
ALTER TABLE "founders" ADD CONSTRAINT "founders_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gallery_images" ADD CONSTRAINT "gallery_images_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "media_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Today's website content (placeholders from apps/shop/content/shop.config.ts).
INSERT INTO "site_content" ("section", "value", "updatedAt") VALUES ('brand', '{"displayName": "Bhini Naturals", "email": "[From Bhini: email]", "phone": "[From Bhini: phone]", "whatsapp": "919000000000", "address": "[From Bhini: address]", "mapUrl": "https://maps.example.com/?q=Bhini+Naturals+Pune"}'::jsonb, CURRENT_TIMESTAMP);
INSERT INTO "site_content" ("section", "value", "updatedAt") VALUES ('social', '{"instagram": "https://instagram.com/example", "facebook": "https://facebook.com/example", "googleReviews": "https://g.page/r/example/review", "youtube": ""}'::jsonb, CURRENT_TIMESTAMP);
INSERT INTO "site_content" ("section", "value", "updatedAt") VALUES ('band', '{"speed": "normal", "messages": [{"text": "Handmade in small batches in Pune", "visible": true}, {"text": "Every pack shows its batch and best-before date", "visible": true}, {"text": "Free delivery in Pune (demo rule)", "visible": true}]}'::jsonb, CURRENT_TIMESTAMP);
INSERT INTO "site_content" ("section", "value", "updatedAt") VALUES ('story', '{"title": "Our Story", "intro": "[From Bhini: one line on who we are]", "story": "[From Bhini: brand story]", "howWeMake": "Small batches, made by hand in Pune. Every pack carries its batch number and best-before date.\n\n[From Bhini: how the products are made]"}'::jsonb, CURRENT_TIMESTAMP);
INSERT INTO "site_content" ("section", "value", "updatedAt") VALUES ('founders', '{"heading": ""}'::jsonb, CURRENT_TIMESTAMP);
INSERT INTO "site_content" ("section", "value", "updatedAt") VALUES ('gallery', '{"onStory": true, "onHome": false}'::jsonb, CURRENT_TIMESTAMP);
INSERT INTO "site_content" ("section", "value", "updatedAt") VALUES ('policies', '{"shipping": {"title": "Shipping & Returns", "body": "Orders are packed and dispatched after payment.\n\nFree delivery in Pune (demo rule).\n\n[From Bhini: delivery areas, charges and timelines]\n\n[From Bhini: returns policy]", "updatedOn": null}, "refund": {"title": "Refund Policy", "body": "[From Bhini: refund policy]", "updatedOn": null}, "privacy": {"title": "Privacy Policy", "body": "We use your mobile number to find your orders, and your address to deliver them.\n\nYour bag, wishlist and recently viewed products are kept on this device only.\n\n[From Bhini: privacy policy]", "updatedOn": null}, "terms": {"title": "Terms & Conditions", "body": "[From Bhini: terms and conditions]", "updatedOn": null}}'::jsonb, CURRENT_TIMESTAMP);
INSERT INTO "founders" ("id", "name", "role", "bio", "quote", "sortOrder", "updatedAt") VALUES ('7a1f0c55-2b3e-4d6f-9a10-23000000f001', '[From Bhini: founder name]', '[From Bhini: founder role]', '[From Bhini: founder bio, 80 to 150 words]', '[From Bhini: a short quote from the founder]', 0, CURRENT_TIMESTAMP);
INSERT INTO "faqs" ("id", "question", "answer", "sortOrder", "updatedAt") VALUES ('7a1f0c55-2b3e-4d6f-9a10-23000000a001', 'Where do you deliver?', 'Free delivery in Pune (demo rule). [From Bhini: delivery areas and charges]', 0, CURRENT_TIMESTAMP);
INSERT INTO "faqs" ("id", "question", "answer", "sortOrder", "updatedAt") VALUES ('7a1f0c55-2b3e-4d6f-9a10-23000000a002', 'How do I track my order?', 'Use Track my order with your mobile number and order number.', 1, CURRENT_TIMESTAMP);
INSERT INTO "faqs" ("id", "question", "answer", "sortOrder", "updatedAt") VALUES ('7a1f0c55-2b3e-4d6f-9a10-23000000a003', 'Do I need an account?', 'No. You check out with your mobile number.', 2, CURRENT_TIMESTAMP);
INSERT INTO "faqs" ("id", "question", "answer", "sortOrder", "updatedAt") VALUES ('7a1f0c55-2b3e-4d6f-9a10-23000000a004', '[From Bhini: question]', '[From Bhini: answer]', 3, CURRENT_TIMESTAMP);
