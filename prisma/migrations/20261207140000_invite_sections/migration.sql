-- Invites keep the Dashboard and Accounting section switches and every
-- price list chosen when the invite was sent, so accepting it gives the
-- person exactly that (before, every section came out on and only the
-- first price list was kept).
ALTER TABLE "Invite" ADD COLUMN "dashboardSections" JSONB;
ALTER TABLE "Invite" ADD COLUMN "accountingSections" JSONB;
ALTER TABLE "Invite" ADD COLUMN "priceListIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
