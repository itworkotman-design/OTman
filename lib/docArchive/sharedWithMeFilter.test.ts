import { describe, expect, it } from "vitest";
import { excludeBrowsableTargets, isReachableByBrowsing } from "./sharedWithMeFilter";

type PathEntry = { hidden: false; folderId: string; name: string | null } | { hidden: true };

const visible = (folderId: string): PathEntry => ({ hidden: false, folderId, name: folderId });
const hidden: PathEntry = { hidden: true };

describe("isReachableByBrowsing", () => {
  it("is reachable when every folder on the path is visible", () => {
    expect(isReachableByBrowsing([visible("a"), visible("b")])).toBe(true);
  });

  it("is not reachable when any folder on the path is hidden", () => {
    expect(isReachableByBrowsing([visible("a"), hidden, visible("c")])).toBe(false);
  });

  it("is not reachable when the path couldn't be resolved", () => {
    expect(isReachableByBrowsing(null)).toBe(false);
    expect(isReachableByBrowsing([])).toBe(false);
  });
});

describe("excludeBrowsableTargets", () => {
  // Paths as GET /folders/:id/path reports them (root first, ending with the folder itself).
  const paths: Record<string, PathEntry[] | null> = {
    open: [visible("root"), visible("open")], // user can browse to it
    blocked: [hidden, visible("blocked")], // an ancestor is hidden from the user
    denied: null, // user can't see the folder at all
  };
  const getPath = async (folderId: string) => paths[folderId] ?? null;

  it("drops folders whose parent the user can already browse to, keeps ancestor-blocked ones", async () => {
    const folders = [
      { id: "f1", parentFolderId: "open" },
      { id: "f2", parentFolderId: "blocked" },
      { id: "f3", parentFolderId: "denied" },
    ];
    const result = await excludeBrowsableTargets({ folders, items: [], getPath });
    expect(result.folders.map((folder) => folder.id)).toEqual(["f2", "f3"]);
  });

  it("drops items whose folder the user can already browse to", async () => {
    const items = [
      { id: "i1", folderId: "open" },
      { id: "i2", folderId: "blocked" },
    ];
    const result = await excludeBrowsableTargets({ folders: [], items, getPath });
    expect(result.items.map((item) => item.id)).toEqual(["i2"]);
  });

  it("looks each parent folder's path up only once", async () => {
    const calls: string[] = [];
    await excludeBrowsableTargets({
      folders: [
        { id: "f1", parentFolderId: "open" },
        { id: "f2", parentFolderId: "open" },
      ],
      items: [{ id: "i1", folderId: "open" }],
      getPath: async (folderId) => {
        calls.push(folderId);
        return paths[folderId] ?? null;
      },
    });
    expect(calls).toEqual(["open"]);
  });
});
