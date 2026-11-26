import { beforeEach, describe, expect, it, vi } from "vitest";

// moveItemShortcut — re-points an existing shortcut at another folder
// (drag & drop in the archive tree). Mirrors create + delete permissions:
// `create` on the folder it leaves AND on the folder it goes to, plus `view`
// on the source item.

const db = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
}));
const archiveMock = vi.hoisted(() => ({
  readItem: vi.fn(),
  getEffectiveCapabilities: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: { archiveItemShortcut: { findFirst: db.findFirst, findUnique: db.findUnique, update: db.update } },
}));
vi.mock("@/lib/docArchive/client", () => ({ archive: archiveMock }));
vi.mock("@/lib/docArchive/folderCodes", () => ({ getItemCodes: vi.fn(), getFolderCodes: vi.fn() }));
vi.mock("@/lib/docArchive/folderStats", () => ({ getItemViewerCounts: vi.fn() }));
const sections = vi.hoisted(() => ({ sectionBelongsToScope: vi.fn() }));
vi.mock("@/lib/docArchive/sections", () => sections);

import { moveItemShortcut } from "./shortcuts";

const ctx = { companyId: "c1", tenantId: "t1", userId: "u1" } as never;

function allowCreateOn(...folderIds: string[]) {
  archiveMock.getEffectiveCapabilities.mockImplementation(async (_ctx: unknown, target: { targetId: string }) => ({
    ok: true,
    value: { create: { allowed: folderIds.includes(target.targetId) } },
  }));
}

describe("moveItemShortcut", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.findFirst.mockResolvedValue({ id: "s1", itemId: "i1", targetFolderId: "fOld" });
    db.findUnique.mockResolvedValue(null);
    db.update.mockResolvedValue({});
    archiveMock.readItem.mockResolvedValue({ ok: true, value: { id: "i1", folderId: "fHome" } });
    allowCreateOn("fOld", "fNew");
  });

  it("moves the shortcut into the new folder, Ungrouped", async () => {
    await expect(moveItemShortcut(ctx, "s1", "fNew")).resolves.toEqual({ ok: true });
    expect(db.update).toHaveBeenCalledWith({ where: { id: "s1" }, data: { targetFolderId: "fNew", sectionId: null } });
  });

  it("can be placed in a section of the destination (Move to folder dialog)", async () => {
    sections.sectionBelongsToScope.mockResolvedValue(true);
    await expect(moveItemShortcut(ctx, "s1", "fNew", "sec1")).resolves.toEqual({ ok: true });
    expect(sections.sectionBelongsToScope).toHaveBeenCalledWith("c1", "t1", "fNew", "sec1");
    expect(db.update).toHaveBeenCalledWith({ where: { id: "s1" }, data: { targetFolderId: "fNew", sectionId: "sec1" } });
  });

  it("INVALID_SECTION for a section that isn't in the destination", async () => {
    sections.sectionBelongsToScope.mockResolvedValue(false);
    await expect(moveItemShortcut(ctx, "s1", "fNew", "elsewhere")).resolves.toEqual({ ok: false, reason: "INVALID_SECTION" });
    expect(db.update).not.toHaveBeenCalled();
  });

  it("NOT_FOUND for an unknown shortcut", async () => {
    db.findFirst.mockResolvedValue(null);
    await expect(moveItemShortcut(ctx, "nope", "fNew")).resolves.toEqual({ ok: false, reason: "NOT_FOUND" });
  });

  it("SAME_FOLDER when it's already there", async () => {
    await expect(moveItemShortcut(ctx, "s1", "fOld")).resolves.toEqual({ ok: false, reason: "SAME_FOLDER" });
    expect(db.update).not.toHaveBeenCalled();
  });

  it("may move into the real item's own folder (Windows-style: a shortcut can sit next to its original)", async () => {
    allowCreateOn("fOld", "fHome");
    await expect(moveItemShortcut(ctx, "s1", "fHome")).resolves.toEqual({ ok: true });
  });

  it("FORBIDDEN without create on the folder it leaves", async () => {
    allowCreateOn("fNew");
    await expect(moveItemShortcut(ctx, "s1", "fNew")).resolves.toEqual({ ok: false, reason: "FORBIDDEN" });
  });

  it("FOLDER_NOT_FOUND without create on the destination", async () => {
    allowCreateOn("fOld");
    await expect(moveItemShortcut(ctx, "s1", "fNew")).resolves.toEqual({ ok: false, reason: "FOLDER_NOT_FOUND" });
  });

  it("ITEM_NOT_FOUND when the caller can't see the source item", async () => {
    archiveMock.readItem.mockResolvedValue({ ok: false });
    await expect(moveItemShortcut(ctx, "s1", "fNew")).resolves.toEqual({ ok: false, reason: "ITEM_NOT_FOUND" });
  });

  it("DUPLICATE when the destination already has a shortcut to that item", async () => {
    db.findUnique.mockResolvedValue({ id: "s2" });
    await expect(moveItemShortcut(ctx, "s1", "fNew")).resolves.toEqual({ ok: false, reason: "DUPLICATE" });
    expect(db.update).not.toHaveBeenCalled();
  });
});
