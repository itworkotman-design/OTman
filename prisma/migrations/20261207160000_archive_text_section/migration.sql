-- AlterEnum
ALTER TYPE "ArchiveContentSectionType" ADD VALUE 'TEXT';

-- CreateTable
CREATE TABLE "ArchiveItemText" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArchiveItemText_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ArchiveItemText_sectionId_key" ON "ArchiveItemText"("sectionId");

-- CreateIndex
CREATE INDEX "ArchiveItemText_companyId_tenantId_itemId_idx" ON "ArchiveItemText"("companyId", "tenantId", "itemId");

-- AddForeignKey
ALTER TABLE "ArchiveItemText" ADD CONSTRAINT "ArchiveItemText_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "ArchiveItemContentSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
