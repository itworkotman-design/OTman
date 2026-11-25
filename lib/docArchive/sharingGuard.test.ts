import { describe, expect, it } from "vitest";
import { checkSharingChange } from "./sharingGuard";

const OWNER = "owner-1";
const ADMIN = "admin-2";

describe("checkSharingChange", () => {
  it("lets the owner change anyone, admins included", () => {
    expect(checkSharingChange({ callerUserId: OWNER, ownerUserId: OWNER, subjectType: "user", subjectId: ADMIN, subjectLevel: "ADMIN" })).toEqual({ ok: true });
    expect(checkSharingChange({ callerUserId: OWNER, ownerUserId: OWNER, subjectType: "role", subjectId: "group-1", subjectLevel: null })).toEqual({ ok: true });
  });

  it("lets a non-owner admin change a viewer", () => {
    expect(checkSharingChange({ callerUserId: ADMIN, ownerUserId: OWNER, subjectType: "user", subjectId: "viewer-3", subjectLevel: "VIEWER" })).toEqual({ ok: true });
  });

  it("stops a non-owner from changing another admin", () => {
    expect(checkSharingChange({ callerUserId: ADMIN, ownerUserId: OWNER, subjectType: "user", subjectId: "admin-4", subjectLevel: "ADMIN" })).toEqual({ ok: false, reason: "ADMIN_PROTECTED" });
  });

  it("stops a non-owner admin from changing their own access", () => {
    expect(checkSharingChange({ callerUserId: ADMIN, ownerUserId: OWNER, subjectType: "user", subjectId: ADMIN, subjectLevel: "ADMIN" })).toEqual({ ok: false, reason: "ADMIN_PROTECTED" });
  });

  it("never lets a non-owner touch the owner", () => {
    expect(checkSharingChange({ callerUserId: ADMIN, ownerUserId: OWNER, subjectType: "user", subjectId: OWNER, subjectLevel: "VIEWER" })).toEqual({ ok: false, reason: "OWNER_PROTECTED" });
  });

  it("keeps whole-group rules owner-only (a group may contain admins)", () => {
    expect(checkSharingChange({ callerUserId: ADMIN, ownerUserId: OWNER, subjectType: "role", subjectId: "group-1", subjectLevel: null })).toEqual({ ok: false, reason: "OWNER_ONLY" });
  });

  it("treats an unknown owner as 'caller is not the owner'", () => {
    expect(checkSharingChange({ callerUserId: ADMIN, ownerUserId: null, subjectType: "user", subjectId: "admin-4", subjectLevel: "ADMIN" })).toEqual({ ok: false, reason: "ADMIN_PROTECTED" });
  });
});
