import { beforeEach, describe, expect, it, vi } from "vitest";

const findFirst = vi.fn();
const removeFromFixedAdminLists = vi.fn();
const handOverArchiveOwnership = vi.fn();
const calls: string[] = [];

vi.mock("@/lib/db", () => ({ prisma: { membership: { findFirst: (...args: unknown[]) => findFirst(...args) } } }));
vi.mock("@/lib/docArchive/client", () => ({ archive: {}, archivePrisma: {} }));
vi.mock("@/lib/docArchive/tenantRoles", () => ({
  getArchiveTenantRoleIds: async () => ({ adminRoleId: "admin-role", viewerRoleId: "viewer-role" }),
  reconcileArchiveRoleAssignment: async () => {},
}));
vi.mock("@/lib/docArchive/groupLevelRoles", () => ({ syncUserGroupLevelRoles: async () => {} }));
vi.mock("@/lib/docArchive/adminDefaultAccess", () => ({
  removeFromFixedAdminLists: (...args: unknown[]) => {
    calls.push("removeFromFixedAdminLists");
    return removeFromFixedAdminLists(...args);
  },
}));
vi.mock("@/lib/docArchive/ownershipHandover", () => ({
  handOverArchiveOwnership: (...args: unknown[]) => {
    calls.push("handOverArchiveOwnership");
    return handOverArchiveOwnership(...args);
  },
}));

import { syncArchiveRoleAssignment } from "./roleSync";

function membershipWithArchive(enabled: boolean, level: "ADMIN" | "VIEWER") {
  return { appAccess: [{ module: "ARCHIVE", enabled, level }] };
}

describe("syncArchiveRoleAssignment — fixed Admin lists", () => {
  beforeEach(() => {
    findFirst.mockReset();
    removeFromFixedAdminLists.mockReset();
    handOverArchiveOwnership.mockReset();
    calls.length = 0;
  });

  it("hands what a demoted Admin owns to the company owner, before clearing fixed lists", async () => {
    findFirst.mockResolvedValue(membershipWithArchive(true, "VIEWER"));
    await syncArchiveRoleAssignment("c1", "t1", "u1");
    expect(handOverArchiveOwnership).toHaveBeenCalledWith("c1", "t1", "u1");
    expect(calls).toEqual(["handOverArchiveOwnership", "removeFromFixedAdminLists"]);
  });

  it("hands ownership over when someone leaves the company too", async () => {
    findFirst.mockResolvedValue(null);
    await syncArchiveRoleAssignment("c1", "t1", "u1");
    expect(handOverArchiveOwnership).toHaveBeenCalledWith("c1", "t1", "u1");
  });

  it("doesn't hand over a current Admin's ownership", async () => {
    findFirst.mockResolvedValue(membershipWithArchive(true, "ADMIN"));
    await syncArchiveRoleAssignment("c1", "t1", "u1");
    expect(handOverArchiveOwnership).not.toHaveBeenCalled();
  });

  it("takes someone demoted to Viewer off every fixed Admin list", async () => {
    findFirst.mockResolvedValue(membershipWithArchive(true, "VIEWER"));
    await syncArchiveRoleAssignment("c1", "t1", "u1");
    expect(removeFromFixedAdminLists).toHaveBeenCalledWith("c1", "t1", "u1");
  });

  it("takes someone whose Archive access was disabled off every fixed Admin list", async () => {
    findFirst.mockResolvedValue(membershipWithArchive(false, "ADMIN"));
    await syncArchiveRoleAssignment("c1", "t1", "u1");
    expect(removeFromFixedAdminLists).toHaveBeenCalledWith("c1", "t1", "u1");
  });

  it("takes someone no longer in the company off every fixed Admin list", async () => {
    findFirst.mockResolvedValue(null);
    await syncArchiveRoleAssignment("c1", "t1", "u1");
    expect(removeFromFixedAdminLists).toHaveBeenCalledWith("c1", "t1", "u1");
  });

  it("leaves a current Admin on their fixed lists", async () => {
    findFirst.mockResolvedValue(membershipWithArchive(true, "ADMIN"));
    await syncArchiveRoleAssignment("c1", "t1", "u1");
    expect(removeFromFixedAdminLists).not.toHaveBeenCalled();
  });
});
