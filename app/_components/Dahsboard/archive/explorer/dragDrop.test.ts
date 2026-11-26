import { describe, expect, it } from "vitest";
import {
  canDropOn,
  hrefAfterMove,
  listingKeysContaining,
  mainListDragEntry,
  mainListDropTarget,
  moveRequest,
  parentFolderKeyFromTreeKey,
  type DraggedEntry,
} from "./dragDrop";
import { ROOT_FOLDER_KEY } from "./location";

const folder = (id: string, treeKey: string, parentFolderId: string | null): DraggedEntry => ({
  kind: "folder",
  id,
  name: id,
  treeKey,
  parentFolderId,
});

describe("parentFolderKeyFromTreeKey", () => {
  it("reads the parent folder from the archive tree key", () => {
    expect(parentFolderKeyFromTreeKey("archive/f1/f2")).toBe("f1");
    expect(parentFolderKeyFromTreeKey("archive/f1/item-i1")).toBe("f1");
  });

  it("a top-level archive folder's parent is the root", () => {
    expect(parentFolderKeyFromTreeKey("archive/f1")).toBe(ROOT_FOLDER_KEY);
  });

  it("is unknown for a top-level Quick access entry (its real parent isn't in the key)", () => {
    expect(parentFolderKeyFromTreeKey("quick/f1")).toBeNull();
    expect(parentFolderKeyFromTreeKey("quick/f1/f2")).toBe("f1");
  });
});

describe("canDropOn", () => {
  it("allows dropping into an unrelated folder", () => {
    expect(canDropOn(folder("f2", "archive/f1/f2", "f1"), { folderId: "f9", treeKey: "archive/f9" })).toBe(true);
  });

  it("rejects dropping a folder onto itself", () => {
    expect(canDropOn(folder("f2", "archive/f1/f2", "f1"), { folderId: "f2", treeKey: "quick/f2" })).toBe(false);
  });

  it("rejects dropping a folder into its own subtree", () => {
    expect(canDropOn(folder("f2", "archive/f1/f2", "f1"), { folderId: "f3", treeKey: "archive/f1/f2/f3" })).toBe(false);
  });

  it("rejects dropping onto the folder it's already in (nothing would change)", () => {
    expect(canDropOn(folder("f2", "archive/f1/f2", "f1"), { folderId: "f1", treeKey: "archive/f1" })).toBe(false);
    const item: DraggedEntry = { kind: "item", id: "i1", name: "i1", treeKey: "archive/f1/item-i1", parentFolderId: "f1" };
    expect(canDropOn(item, { folderId: "f1", treeKey: "archive/f1" })).toBe(false);
    expect(canDropOn(item, { folderId: "f5", treeKey: "archive/f5" })).toBe(true);
  });
});

describe("moveRequest", () => {
  it("uses the same endpoints and bodies as the Move modal, landing in Ungrouped", () => {
    expect(moveRequest("item", "i1", "f9")).toEqual({ url: "/api/archive/items/i1/folder", body: { folderId: "f9", sectionId: null } });
    expect(moveRequest("folder", "f2", "f9")).toEqual({
      url: "/api/archive/folders/f2/parent",
      body: { parentFolderId: "f9", sectionId: null },
    });
  });

  it("moves a shortcut (not its source item) via the shortcut endpoint", () => {
    expect(moveRequest("shortcut", "s1", "f9")).toEqual({ url: "/api/archive/shortcuts/s1", body: { folderId: "f9" } });
  });
});

describe("shortcut drag rules", () => {
  const shortcut: DraggedEntry = { kind: "shortcut", id: "s1", name: "s1", treeKey: "archive/f1/item-s1", parentFolderId: "f1" };

  it("can go anywhere except the folder it already sits in", () => {
    expect(canDropOn(shortcut, { folderId: "f1", treeKey: "archive/f1" })).toBe(false);
    expect(canDropOn(shortcut, { folderId: "f2", treeKey: "archive/f2" })).toBe(true);
  });

  it("is found among item rows by its own shortcut id", () => {
    const children = { f1: { folders: [], items: [{ id: "s1" }] } };
    expect(listingKeysContaining(children, "shortcut", "s1")).toEqual(["f1"]);
  });
});

describe("listingKeysContaining", () => {
  it("finds every cached listing the moved entry appears in", () => {
    const children = {
      [ROOT_FOLDER_KEY]: { folders: [{ id: "f1" }], items: [] },
      f1: { folders: [{ id: "f2" }], items: [{ id: "i1" }] },
      f7: { folders: [], items: [{ id: "i1" }] },
    };
    expect(listingKeysContaining(children, "item", "i1").sort()).toEqual(["f1", "f7"]);
    expect(listingKeysContaining(children, "folder", "f1")).toEqual([ROOT_FOLDER_KEY]);
  });
});

describe("mainListDragEntry", () => {
  it("a top-level folder on the archive root page", () => {
    expect(mainListDragEntry({ kind: "folder", id: "f1", name: "A", isShortcut: false, folderId: null, pathFolderIds: [] })).toEqual({
      kind: "folder",
      id: "f1",
      name: "A",
      treeKey: "archive/f1",
      parentFolderId: ROOT_FOLDER_KEY,
    });
  });

  it("rows inside a folder get the same tree key the tree uses (so own-subtree drops are blocked)", () => {
    const entry = mainListDragEntry({ kind: "folder", id: "f3", name: "C", isShortcut: false, folderId: "f2", pathFolderIds: ["f1", "f2"] });
    expect(entry.treeKey).toBe("archive/f1/f2/f3");
    expect(entry.parentFolderId).toBe("f2");
    expect(canDropOn(entry, { folderId: "f4", treeKey: "archive/f1/f2/f3/f4" })).toBe(false);
  });

  it("items and shortcuts", () => {
    const item = mainListDragEntry({ kind: "item", id: "i1", name: "I", isShortcut: false, folderId: "f2", pathFolderIds: ["f1", "f2"] });
    expect(item).toMatchObject({ kind: "item", treeKey: "archive/f1/f2/item-i1", parentFolderId: "f2" });
    const shortcut = mainListDragEntry({ kind: "item", id: "s1", name: "S", isShortcut: true, folderId: "f2", pathFolderIds: ["f1", "f2"] });
    expect(shortcut.kind).toBe("shortcut");
  });

  it("falls back to a key outside the tree when the folder's path isn't known", () => {
    const entry = mainListDragEntry({ kind: "folder", id: "f3", name: "C", isShortcut: false, folderId: "f2", pathFolderIds: [] });
    expect(entry.treeKey).toBe("main/f3");
    expect(entry.parentFolderId).toBe("f2");
  });
});

describe("mainListDropTarget", () => {
  const target = mainListDropTarget({ id: "f3", folderId: "f2", pathFolderIds: ["f1", "f2"] });

  it("uses the folder's tree key", () => {
    expect(target).toEqual({ folderId: "f3", treeKey: "archive/f1/f2/f3" });
  });

  it("accepts a sibling, refuses the row itself and the row's own parent folder", () => {
    const sibling = mainListDragEntry({ kind: "item", id: "i1", name: "I", isShortcut: false, folderId: "f2", pathFolderIds: ["f1", "f2"] });
    expect(canDropOn(sibling, target)).toBe(true);
    const self = mainListDragEntry({ kind: "folder", id: "f3", name: "C", isShortcut: false, folderId: "f2", pathFolderIds: ["f1", "f2"] });
    expect(canDropOn(self, target)).toBe(false);
  });

  it("refuses a folder dragged from the tree onto one of its own subfolders shown in the list", () => {
    const ancestor: DraggedEntry = { kind: "folder", id: "f1", name: "A", treeKey: "archive/f1", parentFolderId: ROOT_FOLDER_KEY };
    expect(canDropOn(ancestor, target)).toBe(false);
  });
});

describe("hrefAfterMove", () => {
  it("rewrites the current URL when it is the moved entry or inside it", () => {
    expect(hrefAfterMove("/dashboard/archive/1/2F", "/dashboard/archive/1/2F", "/dashboard/archive/5/1F")).toBe("/dashboard/archive/5/1F");
    expect(hrefAfterMove("/dashboard/archive/1/2F/3F/settings", "/dashboard/archive/1/2F", "/dashboard/archive/5/1F")).toBe(
      "/dashboard/archive/5/1F/3F/settings",
    );
  });

  it("leaves unrelated URLs alone (including ones that merely share a prefix)", () => {
    expect(hrefAfterMove("/dashboard/archive/1/2F0", "/dashboard/archive/1/2F", "/dashboard/archive/5/1F")).toBeNull();
    expect(hrefAfterMove("/dashboard/archive", "/dashboard/archive/1/2F", "/dashboard/archive/5/1F")).toBeNull();
  });
});
