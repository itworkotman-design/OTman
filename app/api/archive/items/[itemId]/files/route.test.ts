import { beforeEach, describe, expect, it, vi } from "vitest";

const listFilesForItem = vi.fn();
const findUsers = vi.fn();

vi.mock("@/lib/docArchive/route", () => ({
  requireArchiveMembership: vi.fn(async () => ({ session: {}, membership: {} })),
  archiveErrorStatus: () => 500,
}));

vi.mock("@/lib/docArchive/context", () => ({
  buildArchiveContext: () => ({ companyId: "c1", tenantId: "t1", userId: "u1" }),
}));

vi.mock("@/lib/docArchive/client", () => ({
  ARCHIVE_MAX_UPLOAD_SIZE_BYTES: 1,
  archive: { listFilesForItem: (...args: unknown[]) => listFilesForItem(...args) },
}));

vi.mock("@/lib/docArchive/contentSections", () => ({
  assignOrphanFiles: vi.fn(async () => new Map([["f1", "s1"]])),
  assignFileToSection: vi.fn(),
  getContentSection: vi.fn(),
}));

vi.mock("@/lib/docArchive/fileDescriptions", () => ({
  getFileDescriptionsMap: vi.fn(async () => new Map()),
  setFileDescription: vi.fn(),
}));

vi.mock("@/lib/docArchive/uploadGate", () => ({
  acquireUploadSlot: vi.fn(),
  releaseUploadSlot: vi.fn(),
  requestTooLargeByContentLength: vi.fn(),
}));

vi.mock("@/lib/docArchive/streamMultipartUpload", () => ({
  receiveMultipartUpload: vi.fn(),
  UploadTooLargeError: class extends Error {},
}));

vi.mock("@/lib/db", () => ({
  prisma: { user: { findMany: (...args: unknown[]) => findUsers(...args) } },
}));

import { GET } from "./route";

const file = (id: string, uploadedByUserId: string) => ({
  id,
  originalFileName: `${id}.pdf`,
  mimeType: "application/pdf",
  sizeBytes: 1,
  uploadedByUserId,
  createdAt: "2026-12-07T10:00:00.000Z",
});

describe("GET /api/archive/items/[itemId]/files", () => {
  beforeEach(() => {
    listFilesForItem.mockReset();
    findUsers.mockReset();
  });

  it("adds each file's uploader name (username, else email; null if the user is gone)", async () => {
    listFilesForItem.mockResolvedValue({ ok: true, value: [file("f1", "u1"), file("f2", "u2"), file("f3", "gone")] });
    findUsers.mockResolvedValue([
      { id: "u1", username: "kari", email: "kari@example.com" },
      { id: "u2", username: null, email: "ola@example.com" },
    ]);

    const res = await GET(new Request("http://localhost/api/archive/items/i1/files"), {
      params: Promise.resolve({ itemId: "i1" }),
    });
    const body = await res?.json();

    expect(body.files.map((f: { uploadedByName: string | null }) => f.uploadedByName)).toEqual([
      "kari",
      "ola@example.com",
      null,
    ]);
    expect(body.files[0]).toMatchObject({ createdAt: "2026-12-07T10:00:00.000Z", sectionId: "s1" });
    // One lookup for all uploaders, not one per file.
    expect(findUsers).toHaveBeenCalledTimes(1);
    expect(findUsers.mock.calls[0][0].where.id.in.sort()).toEqual(["gone", "u1", "u2"]);
  });
});
