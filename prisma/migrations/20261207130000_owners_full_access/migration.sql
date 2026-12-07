-- Company owners always have every app at Admin level and every dashboard and
-- accounting section on (lib/users/ownerAccess.ts). Data-only: brings existing
-- owners in line; the app writes these rows for every new owner.

-- Every app, Admin level.
INSERT INTO "MembershipAppAccess" ("id", "membershipId", "module", "enabled", "level", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, m."id", a."module", true, 'ADMIN', NOW(), NOW()
FROM "Membership" m
CROSS JOIN unnest(enum_range(NULL::"AppModule")) AS a("module")
WHERE m."role" = 'OWNER'
ON CONFLICT ("membershipId", "module")
DO UPDATE SET "enabled" = true, "level" = 'ADMIN', "updatedAt" = NOW();

-- Sections: a missing row already means on, so only switched-off rows change.
UPDATE "MembershipDashboardSection" s
SET "enabled" = true, "updatedAt" = NOW()
FROM "Membership" m
WHERE s."membershipId" = m."id" AND m."role" = 'OWNER' AND s."enabled" = false;

UPDATE "MembershipAccountingSection" s
SET "enabled" = true, "updatedAt" = NOW()
FROM "Membership" m
WHERE s."membershipId" = m."id" AND m."role" = 'OWNER' AND s."enabled" = false;

-- Legacy permissions derived from full access (derivePermissionsFromAppAccess).
INSERT INTO "MembershipPermission" ("id", "membershipId", "permission", "createdAt")
SELECT gen_random_uuid()::text, m."id", p."permission"::"Permission", NOW()
FROM "Membership" m
CROSS JOIN (VALUES ('BOOKING_VIEW'), ('BOOKING_CREATE'), ('ARCHIVE_VIEW')) AS p("permission")
WHERE m."role" = 'OWNER'
ON CONFLICT ("membershipId", "permission") DO NOTHING;
