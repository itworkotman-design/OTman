import { beforeEach, describe, expect, it, vi } from "vitest";

// Windows-style shortcuts: "Add shortcut" in the explorer tree creates the
// shortcut right next to its original (same folder), and the user then drags
// it where it should live. So a shortcut in its source item's own folder must
// be creatable AND listed (not silently hidden).

const db = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
  create: vi.fn(),
}));
const archiveMock = vi.hoisted(() => ({
  readItem: vi.fn(),
  getEffectiveCapabilities: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: { archiveItemShortcut: { findMany: db.findMany, findUnique: db.findUnique, create: db.create } },
}));
vi.mock("@/lib/docArchive/client", () => ({ archive: archiveMock }));
vi.mock("@/lib/docArchive/folderCodes", () => ({
  getItemCodes: vi.fn(async () => new Map([["i1", "5.2"]])),
  getFolderCodes: vi.fn(),
}));
vi.mock("@/lib/docArchive/folderStats", () => ({ getItemViewerCounts: vi.fn(async () => new Map()) }));
vi.mock("@/lib/docArchive/sections", () => ({ sectionBelongsToScope: vi.fn() }));

import { createItemShortcut, listInjectedShortcuts } from "./shortcuts";

const ctx = { companyId: "c1", tenantId: "t1", userId: "u1" } as never;

describe("shortcuts in their source item's own folder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    archiveMock.readItem.mockResolvedValue({ ok: true, value: { id: "i1", folderId: "fHome", name: "Contract", status: "active" } });
    archiveMock.getEffectiveCapabilities.mockResolvedValue({ ok: true, value: { create: { allowed: true } } });
    db.findUnique.mockResolvedValue(null);
    db.create.mockResolvedValue({ id: "s-new" });
  });

  it("can be created", async () => {
    await expect(createItemShortcut(ctx, "i1", "fHome", null)).resolves.toEqual({ ok: true, shortcutId: "s-new" });
  });

  it("is listed in that folder", async () => {
    db.findMany.mockResolvedValue([{ id: "s1", itemId: "i1", targetFolderId: "fHome", sectionId: null }]);
    const rows = await listInjectedShortcuts(ctx, "fHome");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "s1", folderId: "fHome", isShortcut: true, code: "5.2" });
  });
});
