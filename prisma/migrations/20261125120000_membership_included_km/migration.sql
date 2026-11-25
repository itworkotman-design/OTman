-- Per-user free km before the km price applies (null = use the price list).
ALTER TABLE "Membership" ADD COLUMN "includedKm" INTEGER;
