-- CreateEnum
CREATE TYPE "AccountingSection" AS ENUM ('FINANCE', 'INSURANCE', 'NOTES');

-- CreateTable
CREATE TABLE "MembershipAccountingSection" (
    "id" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "section" "AccountingSection" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MembershipAccountingSection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MembershipAccountingSection_membershipId_section_key" ON "MembershipAccountingSection"("membershipId", "section");

-- AddForeignKey
ALTER TABLE "MembershipAccountingSection" ADD CONSTRAINT "MembershipAccountingSection_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
