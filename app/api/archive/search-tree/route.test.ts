import { beforeEach, describe, expect, it, vi } from "vitest";

const searchArchiveTree = vi.fn<(...args: unknown[]) => Promise<unknown[]>>(async () => []);
const searchArchiveContent = vi.fn<(...args: unknown[]) => Promise<unknown[]>>(async () => []);

vi.mock("@/lib/docArchive/route", () => ({
  requireArchiveMembership: vi.fn(async () => ({ session: {}, membership: {} })),
}));

vi.mock("@/lib/docArchive/context", () => ({
  buildArchiveContext: () => ({ companyId: "c1", tenantId: "t1", userId: "u1" }),
}));

vi.mock("@/lib/docArchive/searchArchiveTree", () => ({
  searchArchiveTree: (...args: unknown[]) => searchArchiveTree(...args),
}));

vi.mock("@/lib/docArchive/searchArchiveContent", () => ({
  searchArchiveContent: (...args: unknown[]) => searchArchiveContent(...args),
}));

import { GET } from "./route";

describe("GET /api/archive/search-tree", () => {
  beforeEach(() => {
    searchArchiveTree.mockClear();
    searchArchiveContent.mockClear();
  });

  it("uses the dropdown limits by default", async () => {
    const res = await GET(new Request("http://localhost/api/archive/search-tree?q=abc"));
    expect(res?.status).toBe(200);
    expect(searchArchiveTree.mock.calls[0]).toEqual(["c1", "t1", "u1", null, "abc", "dropdown"]);
    expect(searchArchiveContent.mock.calls[0]).toEqual(["c1", "t1", "u1", null, "abc", "dropdown"]);
  });

  it("passes the results-page mode and scope through", async () => {
    await GET(new Request("http://localhost/api/archive/search-tree?q=abc&scope=f1&mode=page"));
    expect(searchArchiveTree.mock.calls[0]).toEqual(["c1", "t1", "u1", "f1", "abc", "page"]);
    expect(searchArchiveContent.mock.calls[0]).toEqual(["c1", "t1", "u1", "f1", "abc", "page"]);
  });
});
