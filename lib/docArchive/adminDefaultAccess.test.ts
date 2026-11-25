import { describe, expect, it, vi } from "vitest";

// Pure functions under test; stub the DB clients (Vitest loads no .env).
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/docArchive/client", () => ({ archive: {}, archivePrisma: {} }));
import { planDefaultAdminRemoval } from "./adminDefaultAccess";
import type { FolderAccessEntry } from "./folderAccessList";

function entry(userId: string, source: FolderAccessEntry["source"]): FolderAccessEntry {
  return { userId, source, local: false, groupRoleId: source === "group" ? "g1" : null };
}

const ADMINS = new Set(["a1", "a2", "a3", "a4"]);

describe("planDefaultAdminRemoval", () => {
  it("freezes a live folder: keeps every other admin who currently has access", () => {
    const entries = [entry("owner", "owner"), entry("a1", "admin-role"), entry("a2", "admin-role"), entry("a3", "admin-role"), entry("v1", "direct")];
    expect(planDefaultAdminRemoval(entries, "a1", ADMINS)).toEqual({ mode: "freeze", keepUserIds: ["a2", "a3"] });
  });

  it("keeps admins who reach the folder through a group too (the role deny would cut them off)", () => {
    const entries = [entry("a1", "admin-role"), entry("a2", "group"), entry("v2", "group")];
    expect(planDefaultAdminRemoval(entries, "a1", ADMINS)).toEqual({ mode: "freeze", keepUserIds: ["a2"] });
  });

  it("doesn't re-add admins who already have their own direct rule", () => {
    const entries = [entry("a1", "admin-role"), entry("a2", "direct"), entry("a3", "admin-role")];
    expect(planDefaultAdminRemoval(entries, "a1", ADMINS)).toEqual({ mode: "freeze", keepUserIds: ["a3"] });
  });

  it("only blocks the person when the folder is already frozen (no admin-role access left)", () => {
    const entries = [entry("owner", "owner"), entry("a1", "direct"), entry("a2", "direct")];
    expect(planDefaultAdminRemoval(entries, "a1", ADMINS)).toEqual({ mode: "deny" });
  });

  it("only blocks the person when they aren't on the live admin default here", () => {
    const entries = [entry("a1", "group"), entry("a2", "admin-role")];
    expect(planDefaultAdminRemoval(entries, "a1", ADMINS)).toEqual({ mode: "deny" });
  });
});
