-- Who sees an archive reminder on their dashboard: these archive-admin users
-- plus the members of these archive groups (role ids). Both empty = every
-- archive admin (the default, so existing reminders keep showing to admins).

-- AlterTable
ALTER TABLE "ArchiveReminder" ADD COLUMN     "recipientRoleIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "recipientUserIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
