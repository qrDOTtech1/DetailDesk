-- Boutique SHW 3DLAB : Service = produit, Booking = commande (additif, aucune donnee supprimee)
ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'nfc';
ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'keychain';
ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'bookmark';
ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'token_clip';
ALTER TYPE "ServiceCategory" ADD VALUE IF NOT EXISTS 'custom';

ALTER TABLE "bookings" ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "bookings" ADD COLUMN "personalization" TEXT;
ALTER TABLE "bookings" ADD COLUMN "delivery_method" TEXT NOT NULL DEFAULT 'pickup';
ALTER TABLE "bookings" ADD COLUMN "shipping_address" TEXT;
ALTER TABLE "bookings" ADD COLUMN "tracking_number" TEXT;
ALTER TABLE "services" ADD COLUMN "image_url" TEXT;
ALTER TABLE "bookings" ADD COLUMN "config_json" JSONB;

CREATE TABLE "nfc_renders" (
    "id" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "params" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "photo_trois_quarts" BYTEA,
    "photo_face" BYTEA,
    "photo_dessus" BYTEA,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "claimed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "nfc_renders_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "nfc_renders_hash_key" ON "nfc_renders"("hash");
CREATE INDEX "nfc_renders_status_created_at_idx" ON "nfc_renders"("status", "created_at");
