import { beforeEach, describe, expect, it, vi } from "vitest";

// Keeping a linked Archive item in step with its person in Accounting: the item is named after the person, and sits in
// the employee / partner folder, or the stopped-working one once the person is inactive.

const db = vi.hoisted(() => ({ memberships: vi.fn(), folders: vi.fn() }));
const archiveMock = vi.hoisted(() => ({ readItem: vi.fn(), renameItem: vi.fn() }));
const moveItemToFolder = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => ({
  prisma: { membership: { findMany: db.memberships }, archivePeopleFolders: { findUnique: db.folders } },
}));
vi.mock("@/lib/docArchive/client", () => ({ archive: archiveMock }));
vi.mock("@/lib/docArchive/moveItem", () => ({ moveItemToFolder }));

import { archiveActors, plannedItemChanges, syncLinkedItem } from "./sync";

const FOLDERS = { employeeFolderId: "fWorkers", partnerFolderId: "fPartners", inactiveFolderId: "fGone" };
const person = (over: Record<string, unknown> = {}) => ({ name: "Arnis Pleskovskis", type: "EMPLOYEE" as const, active: true, ...over });

describe("plannedItemChanges", () => {
  it("changes nothing when the item already fits", () => {
    expect(plannedItemChanges(person(), { name: "Arnis Pleskovskis", folderId: "fWorkers" }, FOLDERS)).toEqual({ name: null, folderId: null });
  });

  it("renames the item after the person", () => {
    expect(plannedItemChanges(person({ name: "Arnis P. Pleskovskis" }), { name: "Arnis Pleskovskis", folderId: "fWorkers" }, FOLDERS)).toEqual({
      name: "Arnis P. Pleskovskis",
      folderId: null,
    });
  });

  it("moves an item between the people folders when the person stops or starts again, or changes type", () => {
    const item = { name: "Arnis Pleskovskis", folderId: "fWorkers" };
    expect(plannedItemChanges(person({ active: false }), item, FOLDERS).folderId).toBe("fGone");
    expect(plannedItemChanges(person(), { ...item, folderId: "fGone" }, FOLDERS).folderId).toBe("fWorkers");
    expect(plannedItemChanges(person({ type: "PARTNER_COMPANY" }), item, FOLDERS).folderId).toBe("fPartners");
  });

  it("leaves an item someone put outside the people folders, and does nothing without the folder set", () => {
    expect(plannedItemChanges(person({ active: false }), { name: "Arnis Pleskovskis", folderId: "fElsewhere" }, FOLDERS).folderId).toBeNull();
    expect(plannedItemChanges(person({ active: false }), { name: "Arnis Pleskovskis", folderId: "fWorkers" }, { ...FOLDERS, inactiveFolderId: null }).folderId).toBeNull();
    expect(plannedItemChanges(person({ active: false }), { name: "Arnis Pleskovskis", folderId: "fWorkers" }, null).folderId).toBeNull();
  });
});

describe("archiveActors", () => {
  it("lists the asked-for users first, then owners, then admins, only active members with archive access", async () => {
    db.memberships.mockResolvedValue([
      { userId: "admin", role: "ADMIN", permissions: [] },
      { userId: "owner", role: "OWNER", permissions: [] },
      { userId: "viewer", role: "USER", permissions: [{ permission: "ARCHIVE_VIEW" }] },
      { userId: "noArchive", role: "USER", permissions: [] },
    ]);
    const actors = await archiveActors("c1", ["noArchive", "viewer", null, "viewer"]);
    expect(actors.map((a) => a.userId)).toEqual(["viewer", "owner", "admin"]);
    expect(actors[0]).toEqual({ userId: "viewer", companyId: "c1", tenantId: "c1", archiveModuleAccess: true });
  });
});

describe("syncLinkedItem", () => {
  const link = { companyId: "c1", tenantId: "c1", itemId: "item1", createdByUserId: "creator" };

  beforeEach(() => {
    vi.clearAllMocks();
    db.folders.mockResolvedValue(FOLDERS);
    db.memberships.mockResolvedValue([
      { userId: "creator", role: "ADMIN", permissions: [] },
      { userId: "owner", role: "OWNER", permissions: [] },
    ]);
    archiveMock.readItem.mockResolvedValue({ ok: true, value: { id: "item1", name: "Arnis Pleskovskis", folderId: "fWorkers" } });
    archiveMock.renameItem.mockResolvedValue({ ok: true });
    moveItemToFolder.mockResolvedValue({ ok: true });
  });

  it("does nothing when the item fits", async () => {
    await expect(syncLinkedItem(link, person(), [])).resolves.toEqual({ ok: true, renamed: false, moved: false });
    expect(archiveMock.renameItem).not.toHaveBeenCalled();
    expect(moveItemToFolder).not.toHaveBeenCalled();
  });

  it("renames and moves as the first actor that is allowed to", async () => {
    // The asked-for user can't rename (no edit right on the item); the next one can.
    archiveMock.renameItem.mockResolvedValueOnce({ ok: false, error: { category: "not_found" } });
    const result = await syncLinkedItem(link, person({ name: "Arnis P. Pleskovskis", active: false }), ["creator"]);
    expect(result).toEqual({ ok: true, renamed: true, moved: true });
    expect(archiveMock.renameItem).toHaveBeenLastCalledWith(expect.objectContaining({ userId: "owner" }), "item1", { name: "Arnis P. Pleskovskis" });
    expect(moveItemToFolder).toHaveBeenCalledWith(expect.objectContaining({ userId: "creator" }), "item1", "fGone");
  });

  it("says so when nobody can open the item", async () => {
    archiveMock.readItem.mockResolvedValue({ ok: false, error: { category: "not_found" } });
    await expect(syncLinkedItem(link, person(), [])).resolves.toEqual({ ok: false, renamed: false, moved: false });
  });
});
