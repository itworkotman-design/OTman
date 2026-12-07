-- Archive folder sections (the named groups folders/items were sorted
-- under) are removed. Folders, items and shortcuts are kept; they just stop
-- being grouped.

-- DropForeignKey
ALTER TABLE "ArchiveFolderCode" DROP CONSTRAINT IF EXISTS "ArchiveFolderCode_sectionId_fkey";

-- DropForeignKey
ALTER TABLE "ArchiveItemCode" DROP CONSTRAINT IF EXISTS "ArchiveItemCode_sectionId_fkey";

-- DropForeignKey
ALTER TABLE "ArchiveItemShortcut" DROP CONSTRAINT IF EXISTS "ArchiveItemShortcut_sectionId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "ArchiveFolderCode_sectionId_idx";

-- DropIndex
DROP INDEX IF EXISTS "ArchiveItemCode_sectionId_idx";

-- AlterTable
ALTER TABLE "ArchiveFolderCode" DROP COLUMN IF EXISTS "sectionId";

-- AlterTable
ALTER TABLE "ArchiveItemCode" DROP COLUMN IF EXISTS "sectionId";

-- AlterTable
ALTER TABLE "ArchiveItemShortcut" DROP COLUMN IF EXISTS "sectionId";

-- DropTable
DROP TABLE IF EXISTS "ArchiveSection";
