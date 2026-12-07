import { describe, expect, it } from "vitest";
import {
  archiveSearchHref,
  groupSearchResults,
  highlightParts,
  type ArchiveContentMatch,
  type ArchiveSearchResult,
} from "./searchResults";

describe("archiveSearchHref", () => {
  it("builds the results-page URL for a whole-archive search", () => {
    expect(archiveSearchHref("  invoice 2024 ", null)).toBe("/dashboard/archive/search?q=invoice+2024");
  });

  it("keeps the folder scope", () => {
    expect(archiveSearchHref("abc", "f-1")).toBe("/dashboard/archive/search?q=abc&scope=f-1");
  });

  it("returns null for an empty query", () => {
    expect(archiveSearchHref("   ", "f-1")).toBeNull();
  });
});

describe("highlightParts", () => {
  it("splits out every case-insensitive occurrence", () => {
    expect(highlightParts("Abc and abc", "abc")).toEqual([
      { text: "Abc", match: true },
      { text: " and ", match: false },
      { text: "abc", match: true },
    ]);
  });

  it("returns the whole text unmatched when the query isn't in it", () => {
    expect(highlightParts("Base Folder", "basefolder")).toEqual([{ text: "Base Folder", match: false }]);
  });

  it("treats regex characters literally", () => {
    expect(highlightParts("a.b (c)", "(c)")).toEqual([
      { text: "a.b ", match: false },
      { text: "(c)", match: true },
    ]);
  });

  it("returns the whole text for an empty query", () => {
    expect(highlightParts("abc", "  ")).toEqual([{ text: "abc", match: false }]);
  });
});

describe("groupSearchResults", () => {
  const folder: ArchiveSearchResult = { type: "folder", id: "f1", name: "Folder", description: null, code: "1" };
  const namedItem: ArchiveSearchResult = {
    type: "item",
    id: "i1",
    folderId: "f1",
    name: "Named",
    description: "desc",
    code: "1.1",
  };
  const base = { folderId: "f1" };
  const matchOnNamed: ArchiveContentMatch = {
    ...base,
    itemId: "i1",
    itemName: "Named",
    itemCode: "1.1",
    kind: "text",
    text: "hello",
  };
  const matchOnOther1: ArchiveContentMatch = {
    ...base,
    itemId: "i2",
    itemName: "Other",
    itemCode: "1.2",
    kind: "fileName",
    fileName: "a.pdf",
    isImage: false,
  };
  const matchOnOther2: ArchiveContentMatch = {
    ...base,
    itemId: "i2",
    itemName: "Other",
    itemCode: "1.2",
    kind: "title",
    text: "Heading",
  };

  it("separates folders from items", () => {
    const grouped = groupSearchResults([folder, namedItem], []);
    expect(grouped.folders.map((f) => f.id)).toEqual(["f1"]);
    expect(grouped.items.map((i) => i.id)).toEqual(["i1"]);
    expect(grouped.items[0]).toMatchObject({ code: "1.1", name: "Named", description: "desc", nameMatched: true });
  });

  it("attaches content matches to the item they belong to, one entry per item", () => {
    const grouped = groupSearchResults([namedItem], [matchOnOther1, matchOnNamed, matchOnOther2]);
    expect(grouped.items.map((i) => i.id)).toEqual(["i1", "i2"]);
    expect(grouped.items[0].contentMatches).toEqual([matchOnNamed]);
    expect(grouped.items[1]).toMatchObject({ code: "1.2", name: "Other", description: null, nameMatched: false });
    expect(grouped.items[1].contentMatches).toEqual([matchOnOther1, matchOnOther2]);
  });

  it("counts every hit", () => {
    const grouped = groupSearchResults([folder, namedItem], [matchOnNamed, matchOnOther1]);
    expect(grouped.total).toBe(4);
  });
});
