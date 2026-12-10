-- People in OtmanAccounting linked to their one Archive item, and where people's items go.
-- CreateTable
CREATE TABLE "ArchivePersonLink" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "accountingPersonId" TEXT NOT NULL,
    "contractsSectionId" TEXT,
    "documentsSectionId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArchivePersonLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArchivePeopleFolders" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeFolderId" TEXT,
    "partnerFolderId" TEXT,
    "inactiveFolderId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArchivePeopleFolders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ArchivePersonLink_itemId_key" ON "ArchivePersonLink"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "ArchivePersonLink_accountingPersonId_key" ON "ArchivePersonLink"("accountingPersonId");

-- CreateIndex
CREATE UNIQUE INDEX "ArchivePersonLink_contractsSectionId_key" ON "ArchivePersonLink"("contractsSectionId");

-- CreateIndex
CREATE UNIQUE INDEX "ArchivePersonLink_documentsSectionId_key" ON "ArchivePersonLink"("documentsSectionId");

-- CreateIndex
CREATE INDEX "ArchivePersonLink_companyId_tenantId_idx" ON "ArchivePersonLink"("companyId", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "ArchivePeopleFolders_companyId_key" ON "ArchivePeopleFolders"("companyId");

-- AddForeignKey
ALTER TABLE "ArchivePersonLink" ADD CONSTRAINT "ArchivePersonLink_contractsSectionId_fkey" FOREIGN KEY ("contractsSectionId") REFERENCES "ArchiveItemContentSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArchivePersonLink" ADD CONSTRAINT "ArchivePersonLink_documentsSectionId_fkey" FOREIGN KEY ("documentsSectionId") REFERENCES "ArchiveItemContentSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

