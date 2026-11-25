import { beforeEach, describe, expect, it, vi } from "vitest";

// Pinning is a personal per-user preference — any user with archive access
// (VIEWER or ADMIN) can pin/unpin for themselves, so the pin routes must
// NOT ask requireArchiveMembership for admin-level access.

const requireArchiveMembership = vi.fn();

vi.mock("@/lib/docArchive/route", () => ({
  requireArchiveMembership: (...args: unknown[]) => requireArchiveMembership(...args),
  archiveErrorStatus: () => 400,
}));

vi.mock("@/lib/docArchive/context", () => ({
  buildArchiveContext: () => ({ companyId: "c1", tenantId: "t1", userId: "u1" }),
}));

vi.mock("@/lib/docArchive/client", () => ({
  archive: {
    pinFolder: vi.fn(async () => ({ ok: true, value: { id: "f1" } })),
    unpinFolder: vi.fn(async () => ({ ok: true, value: undefined })),
    pinItem: vi.fn(async () => ({ ok: true, value: { id: "i1" } })),
    unpinItem: vi.fn(async () => ({ ok: true, value: undefined })),
  },
}));

import * as folderPin from "./folders/[folderId]/pin/route";
import * as itemPin from "./items/[itemId]/pin/route";

function lastOpts() {
  return requireArchiveMembership.mock.calls.at(-1)?.[1] as { requireAdmin?: boolean } | undefined;
}

describe("archive pin routes", () => {
  beforeEach(() => {
    requireArchiveMembership.mockReset();
    requireArchiveMembership.mockResolvedValue({ session: {}, membership: {} });
  });

  const req = () => new Request("http://localhost/api/archive/x/pin", { method: "POST" });

  it.each([
    ["folder POST", () => folderPin.POST(req(), { params: Promise.resolve({ folderId: "f1" }) })],
    ["folder DELETE", () => folderPin.DELETE(req(), { params: Promise.resolve({ folderId: "f1" }) })],
    ["item POST", () => itemPin.POST(req(), { params: Promise.resolve({ itemId: "i1" }) })],
    ["item DELETE", () => itemPin.DELETE(req(), { params: Promise.resolve({ itemId: "i1" }) })],
  ])("%s is allowed for any archive user, not just admins", async (_name, call) => {
    const res = await call();
    expect(res?.status).toBe(200);
    expect(lastOpts()?.requireAdmin).not.toBe(true);
  });
});
