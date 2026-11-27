import { describe, expect, it } from "vitest";
import { planPermissionRebuild, rulesToRevoke } from "./entityReset";

describe("planPermissionRebuild", () => {
  it("a restored top-level folder gets creator rights + the default Admin access", () => {
    expect(planPermissionRebuild({ kind: "folder", id: "root", parentFolderId: null }, [])).toEqual([
      { folderId: "root", creator: true, source: { kind: "root-default" } },
    ]);
  });

  it("a restored subfolder copies its parent, then each descendant copies its own parent, top-down", () => {
    const descendants = [
      { id: "c2", parentFolderId: "c1" },
      { id: "c1", parentFolderId: "top" },
      { id: "c3", parentFolderId: "top" },
    ];
    expect(planPermissionRebuild({ kind: "folder", id: "top", parentFolderId: "p" }, descendants)).toEqual([
      { folderId: "top", creator: true, source: { kind: "copy-parent", fromFolderId: "p" } },
      { folderId: "c1", creator: false, source: { kind: "copy-parent", fromFolderId: "top" } },
      { folderId: "c3", creator: false, source: { kind: "copy-parent", fromFolderId: "top" } },
      { folderId: "c2", creator: false, source: { kind: "copy-parent", fromFolderId: "c1" } },
    ]);
  });

  it("an item just inherits from its folder (nothing to grant, like a new item)", () => {
    expect(planPermissionRebuild({ kind: "item", id: "i1", parentFolderId: "f" }, [])).toEqual([]);
  });

  it("ignores descendants that aren't connected to the restored folder", () => {
    expect(planPermissionRebuild({ kind: "folder", id: "top", parentFolderId: null }, [{ id: "x", parentFolderId: "elsewhere" }])).toEqual([
      { folderId: "top", creator: true, source: { kind: "root-default" } },
    ]);
  });
});

describe("rulesToRevoke", () => {
  const rule = (id: string, subjectId: string, action: string, effect: "allow" | "deny" = "allow") => ({
    id,
    subjectType: "user" as const,
    subjectId,
    action,
    effect,
  });

  it("revokes every active rule that isn't one of the wanted ones", () => {
    const active = [rule("1", "me", "view"), rule("2", "me", "edit"), rule("3", "bob", "view"), rule("4", "carl", "view", "deny")];
    const wanted = [
      { subjectType: "user" as const, subjectId: "me", action: "view", effect: "allow" as const },
      { subjectType: "user" as const, subjectId: "me", action: "edit", effect: "allow" as const },
    ];
    expect(rulesToRevoke(active, wanted)).toEqual(["3", "4"]);
  });

  it("an opposite-effect rule for the same subject/action is not a match", () => {
    expect(rulesToRevoke([rule("1", "me", "view", "deny")], [{ subjectType: "user", subjectId: "me", action: "view", effect: "allow" }])).toEqual(["1"]);
  });

  it("nothing wanted (an item): everything goes", () => {
    expect(rulesToRevoke([rule("1", "me", "view"), rule("2", "bob", "edit")], [])).toEqual(["1", "2"]);
  });
});
