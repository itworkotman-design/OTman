import { describe, expect, it, vi } from "vitest";
import { ALL_MODULES } from "./appAccessDefaults";
import { ALL_DASHBOARD_SECTIONS } from "./dashboardSections";
import { ALL_ACCOUNTING_SECTIONS } from "./accountingSections";
import { OWNER_ACCOUNTING_SECTIONS, OWNER_APP_ACCESS, OWNER_DASHBOARD_SECTIONS, grantOwnerFullAccess } from "./ownerAccess";

describe("owner access: everything on, always", () => {
  it("every app at Admin level", () => {
    expect(OWNER_APP_ACCESS).toEqual(ALL_MODULES.map((module) => ({ module, enabled: true, level: "ADMIN" })));
  });

  it("every dashboard and accounting section on", () => {
    expect(OWNER_DASHBOARD_SECTIONS).toEqual(ALL_DASHBOARD_SECTIONS.map((section) => ({ section, enabled: true })));
    expect(OWNER_ACCOUNTING_SECTIONS).toEqual(ALL_ACCOUNTING_SECTIONS.map((section) => ({ section, enabled: true })));
  });

  it("grantOwnerFullAccess writes every app, section and the derived legacy permissions", async () => {
    const tx = {
      membershipAppAccess: { upsert: vi.fn() },
      membershipDashboardSection: { upsert: vi.fn() },
      membershipAccountingSection: { upsert: vi.fn() },
      membershipPermission: { deleteMany: vi.fn(), createMany: vi.fn() },
    };

    await grantOwnerFullAccess(tx as never, "m1");

    expect(tx.membershipAppAccess.upsert).toHaveBeenCalledTimes(ALL_MODULES.length);
    expect(tx.membershipAppAccess.upsert).toHaveBeenCalledWith({
      where: { membershipId_module: { membershipId: "m1", module: "ACCOUNTING" } },
      create: { membershipId: "m1", module: "ACCOUNTING", enabled: true, level: "ADMIN" },
      update: { enabled: true, level: "ADMIN" },
    });
    expect(tx.membershipDashboardSection.upsert).toHaveBeenCalledTimes(ALL_DASHBOARD_SECTIONS.length);
    expect(tx.membershipDashboardSection.upsert).toHaveBeenCalledWith({
      where: { membershipId_section: { membershipId: "m1", section: "CONVERSATIONS" } },
      create: { membershipId: "m1", section: "CONVERSATIONS", enabled: true },
      update: { enabled: true },
    });
    expect(tx.membershipAccountingSection.upsert).toHaveBeenCalledTimes(ALL_ACCOUNTING_SECTIONS.length);
    expect(tx.membershipPermission.deleteMany).toHaveBeenCalledWith({ where: { membershipId: "m1" } });
    expect(tx.membershipPermission.createMany).toHaveBeenCalledWith({
      data: [
        { membershipId: "m1", permission: "BOOKING_VIEW" },
        { membershipId: "m1", permission: "BOOKING_CREATE" },
        { membershipId: "m1", permission: "ARCHIVE_VIEW" },
      ],
    });
  });
});
