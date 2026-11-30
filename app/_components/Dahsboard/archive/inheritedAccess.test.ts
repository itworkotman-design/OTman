import { describe, expect, it } from "vitest";
import { inheritedAccessRows, usersWithAccess, type EffectiveAccessEntry } from "./inheritedAccess";

const entries: EffectiveAccessEntry[] = [
  { userId: "owner", source: "owner", local: true, groupRoleId: null },
  { userId: "local-direct", source: "direct", local: true, groupRoleId: null },
  { userId: "folder-direct", source: "direct", local: false, groupRoleId: null },
  { userId: "folder-group", source: "group", local: false, groupRoleId: "g1" },
  { userId: "local-group", source: "group", local: true, groupRoleId: "g2" },
  { userId: "admin", source: "admin-role", local: false, groupRoleId: null },
  { userId: "viewer", source: "viewer-role", local: false, groupRoleId: null },
];

describe("inheritedAccessRows", () => {
  it("returns people who reach the target only through a parent folder's direct or group grant", () => {
    expect(inheritedAccessRows(entries)).toEqual([
      { userId: "folder-direct", source: "direct", groupRoleId: null },
      { userId: "folder-group", source: "group", groupRoleId: "g1" },
    ]);
  });

  it("is empty when nothing is inherited", () => {
    expect(inheritedAccessRows(entries.filter((e) => e.local))).toEqual([]);
  });
});

describe("usersWithAccess", () => {
  it("collects everyone with effective access, however they got it", () => {
    expect(usersWithAccess(entries)).toEqual(
      new Set(["owner", "local-direct", "folder-direct", "folder-group", "local-group", "admin", "viewer"]),
    );
  });
});
