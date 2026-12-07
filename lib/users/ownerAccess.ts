import type { Prisma } from "@prisma/client";
import { ALL_MODULES, derivePermissionsFromAppAccess, type AppAccessRow } from "@/lib/users/appAccessDefaults";
import { ALL_DASHBOARD_SECTIONS, type DashboardSectionRow } from "@/lib/users/dashboardSections";
import { ALL_ACCOUNTING_SECTIONS, type AccountingSectionRow } from "@/lib/users/accountingSections";

// A company OWNER always has every app at Admin level and every Dashboard and
// Accounting section on. Nothing about an owner's access can be switched off:
// the Edit user form shows no switches for them, and every write path
// (app-access route, role change, user create, invite accept) writes these
// rows for an owner whatever was submitted. Kept as real rows (not only a
// read-time rule) because many places, e.g. the archive role sync, read the
// MembershipAppAccess rows directly.

export const OWNER_APP_ACCESS: AppAccessRow[] = ALL_MODULES.map((module) => ({ module, enabled: true, level: "ADMIN" }));

export const OWNER_DASHBOARD_SECTIONS: DashboardSectionRow[] = ALL_DASHBOARD_SECTIONS.map((section) => ({
  section,
  enabled: true,
}));

export const OWNER_ACCOUNTING_SECTIONS: AccountingSectionRow[] = ALL_ACCOUNTING_SECTIONS.map((section) => ({
  section,
  enabled: true,
}));

type OwnerAccessClient = Pick<
  Prisma.TransactionClient,
  "membershipAppAccess" | "membershipDashboardSection" | "membershipAccountingSection" | "membershipPermission"
>;

// Writes the owner rows (and the legacy permissions derived from them) for
// one membership. Call inside the transaction that makes someone an owner;
// call syncArchiveRoleAssignment afterwards, like every other access write.
export async function grantOwnerFullAccess(tx: OwnerAccessClient, membershipId: string): Promise<void> {
  for (const row of OWNER_APP_ACCESS) {
    await tx.membershipAppAccess.upsert({
      where: { membershipId_module: { membershipId, module: row.module } },
      create: { membershipId, module: row.module, enabled: row.enabled, level: row.level },
      update: { enabled: row.enabled, level: row.level },
    });
  }

  for (const row of OWNER_DASHBOARD_SECTIONS) {
    await tx.membershipDashboardSection.upsert({
      where: { membershipId_section: { membershipId, section: row.section } },
      create: { membershipId, section: row.section, enabled: row.enabled },
      update: { enabled: row.enabled },
    });
  }

  for (const row of OWNER_ACCOUNTING_SECTIONS) {
    await tx.membershipAccountingSection.upsert({
      where: { membershipId_section: { membershipId, section: row.section } },
      create: { membershipId, section: row.section, enabled: row.enabled },
      update: { enabled: row.enabled },
    });
  }

  await tx.membershipPermission.deleteMany({ where: { membershipId } });
  await tx.membershipPermission.createMany({
    data: derivePermissionsFromAppAccess(OWNER_APP_ACCESS).map((permission) => ({ membershipId, permission })),
  });
}
