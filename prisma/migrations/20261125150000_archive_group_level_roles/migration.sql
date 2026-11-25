-- CreateTable
CREATE TABLE "ArchiveGroupLevelRole" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "groupRoleId" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArchiveGroupLevelRole_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ArchiveGroupLevelRole_roleId_key" ON "ArchiveGroupLevelRole"("roleId");

-- CreateIndex
CREATE UNIQUE INDEX "ArchiveGroupLevelRole_groupRoleId_level_key" ON "ArchiveGroupLevelRole"("groupRoleId", "level");

-- CreateIndex
CREATE INDEX "ArchiveGroupLevelRole_companyId_idx" ON "ArchiveGroupLevelRole"("companyId");
