import { beforeEach, describe, expect, it, vi } from "vitest";

// The files on a person's linked Archive item, for their page in Accounting (Finance users): listed by section, and
// downloaded one at a time, only ever from that one item.

const db = vi.hoisted(() => ({ link: vi.fn(), memberships: vi.fn(), sections: vi.fn() }));
const archiveMock = vi.hoisted(() => ({ readItem: vi.fn(), listFilesForItem: vi.fn(), downloadFile: vi.fn() }));
const helpers = vi.hoisted(() => ({ assignOrphanFiles: vi.fn(), getFileDescriptionsMap: vi.fn(), getItemCodes: vi.fn() }));

vi.mock("@/lib/db", () => ({
  prisma: {
    archivePersonLink: { findUnique: db.link },
    membership: { findMany: db.memberships },
    archiveItemContentSection: { findMany: db.sections },
  },
}));
vi.mock("@/lib/docArchive/client", () => ({ archive: archiveMock }));
vi.mock("@/lib/docArchive/moveItem", () => ({ moveItemToFolder: vi.fn() }));
vi.mock("@/lib/docArchive/contentSections", () => ({ assignOrphanFiles: helpers.assignOrphanFiles }));
vi.mock("@/lib/docArchive/fileDescriptions", () => ({ getFileDescriptionsMap: helpers.getFileDescriptionsMap }));
vi.mock("@/lib/docArchive/folderCodes", () => ({ getItemCodes: helpers.getItemCodes }));

import { listLinkedPersonFiles, readLinkedPersonFile } from "./accountingFiles";

const LINK = { id: "link1", companyId: "c1", tenantId: "c1", itemId: "item1", accountingPersonId: "p1", createdByUserId: "creator", contractsSectionId: "sMerged" };
const file = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  originalFileName: `${id}.pdf`,
  mimeType: "application/pdf",
  sizeBytes: 1200,
  createdAt: new Date("2026-12-10T10:00:00Z"),
  uploadedByUserId: "u9",
  ...over,
});

describe("listLinkedPersonFiles", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.link.mockResolvedValue(LINK);
    db.memberships.mockResolvedValue([{ userId: "creator", role: "ADMIN", permissions: [] }]);
    archiveMock.readItem.mockResolvedValue({ ok: true, value: { id: "item1", name: "Arnis Pleskovskis", folderId: "fWorkers" } });
    archiveMock.listFilesForItem.mockResolvedValue({ ok: true, value: [file("contract"), file("photo", { mimeType: "image/jpeg", originalFileName: "id.jpg" }), file("loose")] });
    helpers.assignOrphanFiles.mockResolvedValue(new Map([["contract", "sMerged"], ["photo", "sImages"], ["loose", "sGone"]]));
    helpers.getFileDescriptionsMap.mockResolvedValue(new Map([["contract", "Signed 2026"]]));
    helpers.getItemCodes.mockResolvedValue(new Map([["item1", "1.2F.7"]]));
    db.sections.mockResolvedValue([
      { id: "sImages", type: "IMAGES" },
      { id: "sMerged", type: "FILES" },
    ]);
  });

  it("lists the item's files by section, in the item's order, with its address in Archive", async () => {
    await expect(listLinkedPersonFiles("c1", "p1")).resolves.toEqual({
      item: { id: "item1", name: "Arnis Pleskovskis", path: "/dashboard/archive/1/2F/7" },
      sections: [
        { id: "sImages", label: "Images", files: [{ id: "photo", name: "id.jpg", mimeType: "image/jpeg", sizeBytes: 1200, createdAt: "2026-12-10T10:00:00.000Z", description: null }] },
        { id: "sMerged", label: "Contracts", files: [{ id: "contract", name: "contract.pdf", mimeType: "application/pdf", sizeBytes: 1200, createdAt: "2026-12-10T10:00:00.000Z", description: "Signed 2026" }] },
        // A file whose section is gone still shows, at the end.
        { id: null, label: "Other files", files: [expect.objectContaining({ id: "loose" })] },
      ],
    });
    // Read as the one who made the link: Finance users needn't have access in Archive.
    expect(archiveMock.listFilesForItem).toHaveBeenCalledWith(expect.objectContaining({ userId: "creator" }), "item1");
  });

  it("is null for a person who isn't linked, in another company, or whose item is gone", async () => {
    db.link.mockResolvedValueOnce(null);
    await expect(listLinkedPersonFiles("c1", "p1")).resolves.toBeNull();
    db.link.mockResolvedValueOnce({ ...LINK, companyId: "other" });
    await expect(listLinkedPersonFiles("c1", "p1")).resolves.toBeNull();
    archiveMock.readItem.mockResolvedValue({ ok: false, error: { category: "not_found" } });
    await expect(listLinkedPersonFiles("c1", "p1")).resolves.toBeNull();
  });
});

describe("readLinkedPersonFile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.link.mockResolvedValue(LINK);
    db.memberships.mockResolvedValue([{ userId: "creator", role: "ADMIN", permissions: [] }]);
    archiveMock.readItem.mockResolvedValue({ ok: true, value: { id: "item1", name: "Arnis Pleskovskis", folderId: "fWorkers" } });
    archiveMock.listFilesForItem.mockResolvedValue({ ok: true, value: [file("contract")] });
    archiveMock.downloadFile.mockResolvedValue({ ok: true, value: { file: { originalFileName: "contract.pdf", mimeType: "application/pdf", sizeBytes: 2 }, content: new Uint8Array([1, 2]) } });
  });

  it("gives a file on the person's item", async () => {
    await expect(readLinkedPersonFile("c1", "p1", "contract")).resolves.toEqual({
      fileName: "contract.pdf",
      mimeType: "application/pdf",
      sizeBytes: 2,
      content: new Uint8Array([1, 2]),
    });
  });

  it("refuses a file that isn't on that item", async () => {
    await expect(readLinkedPersonFile("c1", "p1", "someone-elses")).resolves.toBeNull();
    expect(archiveMock.downloadFile).not.toHaveBeenCalled();
  });
});
