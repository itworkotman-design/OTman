import { describe, expect, it } from "vitest";
import {
  buildCodeLocation,
  buildSharedLocation,
  buildShortcutLocation,
  fallbackLocation,
  parseAddressInput,
  treeExpansionKeys,
  addTargetFor,
} from "./location";

const ARCHIVE = "/dashboard/archive";

describe("buildCodeLocation", () => {
  it("folder: one crumb per path entry, Up goes to the parent", () => {
    const loc = buildCodeLocation({
      path: [
        { hidden: false, folderId: "f1", name: "Customers" },
        { hidden: false, folderId: "f2", name: "Acme" },
      ],
      codePath: ["53", "1F"],
      current: { kind: "folder", id: "f2", name: "Acme" },
    });

    expect(loc.crumbs.map((c) => [c.label, c.href, c.folderId])).toEqual([
      ["Customers", `${ARCHIVE}/53`, "f1"],
      ["Acme", `${ARCHIVE}/53/1F`, "f2"],
    ]);
    expect(loc.upHref).toBe(`${ARCHIVE}/53`);
    expect(loc.folderId).toBe("f2");
    expect(loc.code).toBe("53.1F");
    expect(loc.expandFolderIds).toEqual(["f1", "f2"]);
  });

  it("root-level folder: Up goes to the archive root", () => {
    const loc = buildCodeLocation({
      path: [{ hidden: false, folderId: "f1", name: "Customers" }],
      codePath: ["53"],
      current: { kind: "folder", id: "f1", name: "Customers" },
    });
    expect(loc.upHref).toBe(ARCHIVE);
  });

  it("uses the freshly loaded name for the current folder over a stale path name", () => {
    const loc = buildCodeLocation({
      path: [{ hidden: false, folderId: "f1", name: "Old" }],
      codePath: ["53"],
      current: { kind: "folder", id: "f1", name: "New" },
    });
    expect(loc.crumbs[0].label).toBe("New");
  });

  it("collapses a run of hidden ancestors into one non-clickable ellipsis and stops tree expansion there", () => {
    const loc = buildCodeLocation({
      path: [
        { hidden: false, folderId: "f1", name: "Top" },
        { hidden: true },
        { hidden: true },
        { hidden: false, folderId: "f4", name: "Deep" },
      ],
      codePath: ["1", "2F", "3F", "4F"],
      current: { kind: "folder", id: "f4", name: "Deep" },
    });
    expect(loc.crumbs.map((c) => [c.label, c.href])).toEqual([
      ["Top", `${ARCHIVE}/1`],
      ["…", null],
      ["Deep", `${ARCHIVE}/1/2F/3F/4F`],
    ]);
    // Parent is hidden — Up skips to the nearest visible ancestor.
    expect(loc.upHref).toBe(`${ARCHIVE}/1`);
    expect(loc.expandFolderIds).toEqual(["f1"]);
  });

  it("item: folder crumbs then the item; Up goes to its folder; no subfolder dropdown on the item", () => {
    const loc = buildCodeLocation({
      path: [{ hidden: false, folderId: "f1", name: "Customers" }],
      codePath: ["53", "7"],
      current: { kind: "item", id: "i1", name: "Contract" },
    });
    expect(loc.crumbs.map((c) => [c.label, c.href, c.folderId])).toEqual([
      ["Customers", `${ARCHIVE}/53`, "f1"],
      ["Contract", `${ARCHIVE}/53/7`, null],
    ]);
    expect(loc.upHref).toBe(`${ARCHIVE}/53`);
    expect(loc.folderId).toBe("f1");
    expect(loc.expandFolderIds).toEqual(["f1"]);
  });
});

describe("buildSharedLocation", () => {
  it("puts the entity under 'Shared with me' and Up returns to that list", () => {
    const loc = buildSharedLocation({ kind: "folder", id: "f9", name: "Shared stuff", locale: "en", locatedInName: "Parent" });
    expect(loc.crumbs.map((c) => [c.label, c.href])).toEqual([
      ["Shared with me", `${ARCHIVE}/shared`],
      ["Shared stuff", `${ARCHIVE}/shared/folder/f9`],
    ]);
    expect(loc.upHref).toBe(`${ARCHIVE}/shared`);
    expect(loc.folderId).toBe("f9");
    expect(loc.code).toBeNull();
    expect(loc.hint).toBe("(in Parent)");
  });
});

describe("buildShortcutLocation", () => {
  it("shows the shortcut inside the folder it was placed in", () => {
    const loc = buildShortcutLocation({
      shortcutId: "s1",
      name: "Contract",
      targetFolderPath: [{ hidden: false, folderId: "f1", name: "Customers" }],
      targetFolderCode: "53",
    });
    expect(loc.crumbs.map((c) => [c.label, c.href])).toEqual([
      ["Customers", `${ARCHIVE}/53`],
      ["Contract", `${ARCHIVE}/shortcut/s1`],
    ]);
    expect(loc.upHref).toBe(`${ARCHIVE}/53`);
  });
});

describe("fallbackLocation", () => {
  const noNames = () => null;

  it("archive root has no crumbs and no Up", () => {
    const loc = fallbackLocation(ARCHIVE, "en", noNames);
    expect(loc.crumbs).toEqual([]);
    expect(loc.upHref).toBeNull();
  });

  it("static pages get a single crumb and Up to the root", () => {
    expect(fallbackLocation(`${ARCHIVE}/recoverable`, "en", noNames).crumbs[0].label).toBe("Recoverable");
    expect(fallbackLocation(`${ARCHIVE}/search`, "nb", noNames).crumbs[0].label).toBe("Søk");
    expect(fallbackLocation(`${ARCHIVE}/shared`, "en", noNames).upHref).toBe(ARCHIVE);
  });

  it("code paths use known names, falling back to the display code", () => {
    const names = (code: string) => (code === "53" ? "Customers" : null);
    const loc = fallbackLocation(`${ARCHIVE}/53/1F`, "en", names);
    expect(loc.crumbs.map((c) => [c.label, c.href])).toEqual([
      ["Customers", `${ARCHIVE}/53`],
      ["53.1F", `${ARCHIVE}/53/1F`],
    ]);
    expect(loc.upHref).toBe(`${ARCHIVE}/53`);
    expect(loc.code).toBe("53.1F");
  });

  it("settings pages add a Settings crumb and Up returns to the entity", () => {
    const loc = fallbackLocation(`${ARCHIVE}/53/1F/settings`, "en", noNames);
    expect(loc.crumbs.at(-1)).toMatchObject({ label: "Settings", href: `${ARCHIVE}/53/1F/settings` });
    expect(loc.upHref).toBe(`${ARCHIVE}/53/1F`);
    expect(loc.code).toBe("53.1F");
  });

  it("ui-lab is a static page, not a code path", () => {
    const loc = fallbackLocation(`${ARCHIVE}/ui-lab`, "en", noNames);
    expect(loc.code).toBeNull();
    expect(loc.upHref).toBe(ARCHIVE);
  });
});

describe("parseAddressInput", () => {
  it("accepts dotted display codes", () => {
    expect(parseAddressInput("53.1F")).toBe(`${ARCHIVE}/53/1F`);
    expect(parseAddressInput("  53 . 1F ")).toBe(`${ARCHIVE}/53/1F`);
  });

  it("accepts slash paths and full archive URLs", () => {
    expect(parseAddressInput("53/1F")).toBe(`${ARCHIVE}/53/1F`);
    expect(parseAddressInput("/dashboard/archive/53/1F/")).toBe(`${ARCHIVE}/53/1F`);
    expect(parseAddressInput("https://example.com/dashboard/archive/53/1F?x=1")).toBe(`${ARCHIVE}/53/1F`);
  });

  it("empty input or the bare archive path goes to the root", () => {
    expect(parseAddressInput("")).toBe(ARCHIVE);
    expect(parseAddressInput("/dashboard/archive")).toBe(ARCHIVE);
  });

  it("rejects input with characters that can't be part of a code", () => {
    expect(parseAddressInput("53.<script>")).toBeNull();
    expect(parseAddressInput("https://evil.com/x")).toBeNull();
  });
});

describe("treeExpansionKeys", () => {
  it("builds the nested node keys for each ancestor under a tree root", () => {
    expect(treeExpansionKeys("archive", ["f1", "f2", "f3"])).toEqual([
      "archive",
      "archive/f1",
      "archive/f1/f2",
      "archive/f1/f2/f3",
    ]);
  });
});

describe("addTargetFor", () => {
  const folderLocation = (folderId: string | null, expandFolderIds: string[]) => ({
    crumbs: [],
    upHref: null,
    folderId,
    code: null,
    expandFolderIds,
  });

  it("archive root: only a new folder, created at the root", () => {
    expect(addTargetFor(ARCHIVE, folderLocation(null, []))).toEqual({
      folderId: null,
      treeKey: "archive",
      kinds: ["folder"],
    });
  });

  it("inside a folder: a new folder or item in that folder, expanding its tree row", () => {
    expect(addTargetFor(`${ARCHIVE}/53/1F`, folderLocation("f2", ["f1", "f2"]))).toEqual({
      folderId: "f2",
      treeKey: "archive/f1/f2",
      kinds: ["folder", "item"],
    });
  });

  it("on an item: adds next to it, in the item's folder", () => {
    expect(addTargetFor(`${ARCHIVE}/53/1F/2`, folderLocation("f2", ["f1", "f2"]))).toEqual({
      folderId: "f2",
      treeKey: "archive/f1/f2",
      kinds: ["folder", "item"],
    });
  });

  it("falls back to expanding the root row when the folder's tree path isn't known (hidden ancestors)", () => {
    expect(addTargetFor(`${ARCHIVE}/53/1F`, folderLocation("f2", ["f9"]))?.treeKey).toBe("archive");
  });

  it("offers nothing under Shared with me", () => {
    expect(addTargetFor(`${ARCHIVE}/shared/folder/f2`, folderLocation("f2", []))).toBeNull();
  });

  it("offers nothing where there's no folder to add to (search, recoverable, a page still loading)", () => {
    expect(addTargetFor(`${ARCHIVE}/search`, folderLocation(null, []))).toBeNull();
    expect(addTargetFor(`${ARCHIVE}/recoverable`, folderLocation(null, []))).toBeNull();
    expect(addTargetFor(`${ARCHIVE}/53/1F`, folderLocation(null, []))).toBeNull();
  });
});
