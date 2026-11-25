import { describe, expect, it, vi } from "vitest";

// Pure functions under test; stub the DB clients (Vitest loads no .env).
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/docArchive/client", () => ({ archive: {}, archivePrisma: {} }));
import { collapseGroupLevelRules, targetGroupLevel, type GroupLevelRoleInfo } from "./groupLevelRoles";

describe("targetGroupLevel", () => {
  it("puts a group member in the half matching their Archive level", () => {
    expect(targetGroupLevel(true, { enabled: true, level: "ADMIN" })).toBe("ADMIN");
    expect(targetGroupLevel(true, { enabled: true, level: "VIEWER" })).toBe("VIEWER");
  });

  it("puts nobody in either half when they're not in the group or have no Archive access", () => {
    expect(targetGroupLevel(false, { enabled: true, level: "ADMIN" })).toBeNull();
    expect(targetGroupLevel(true, { enabled: false, level: "ADMIN" })).toBeNull();
  });
});

describe("collapseGroupLevelRules", () => {
  const map = new Map<string, GroupLevelRoleInfo>([
    ["g1-admins", { groupRoleId: "g1", level: "ADMIN" }],
    ["g1-viewers", { groupRoleId: "g1", level: "VIEWER" }],
  ]);

  it("shows a group's two hidden halves as one group row, described by its admin half", () => {
    const rules = [
      { subjectType: "role" as const, subjectId: "g1-admins", action: "view" as const, effect: "allow" as const },
      { subjectType: "role" as const, subjectId: "g1-admins", action: "edit" as const, effect: "allow" as const },
      { subjectType: "role" as const, subjectId: "g1-viewers", action: "view" as const, effect: "allow" as const },
      { subjectType: "user" as const, subjectId: "u1", action: "view" as const, effect: "allow" as const },
    ];
    expect(collapseGroupLevelRules(rules, map)).toEqual([
      { subjectType: "user", subjectId: "u1", action: "view", effect: "allow" },
      { subjectType: "role", subjectId: "g1", action: "view", effect: "allow" },
      { subjectType: "role", subjectId: "g1", action: "edit", effect: "allow" },
    ]);
  });

  it("falls back to the viewer half when only that half was shared (non-owner share)", () => {
    const rules = [{ subjectType: "role" as const, subjectId: "g1-viewers", action: "view" as const, effect: "allow" as const }];
    expect(collapseGroupLevelRules(rules, map)).toEqual([{ subjectType: "role", subjectId: "g1", action: "view", effect: "allow" }]);
  });

  it("leaves unrelated role rules alone", () => {
    const rules = [{ subjectType: "role" as const, subjectId: "legacy", action: "view" as const, effect: "allow" as const }];
    expect(collapseGroupLevelRules(rules, map)).toEqual(rules);
  });
});
