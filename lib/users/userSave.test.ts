import { describe, expect, it, vi } from "vitest";
import { isUserFormLocked, planUserSave, runUserSave } from "./userSave";

describe("planUserSave (one Save in Edit user does everything, in order)", () => {
  it("active person, no status change: profile, then access", () => {
    expect(planUserSave({ active: true, role: "USER" }, { active: true, role: "USER" })).toEqual(["profile", "appAccess"]);
  });

  it("role changes go before access, so access is saved against the new role", () => {
    expect(planUserSave({ active: true, role: "OWNER" }, { active: true, role: "ADMIN" })).toEqual([
      "profile",
      "role",
      "appAccess",
    ]);
  });

  it("enabling a disabled person comes first, then the edits made in the same go", () => {
    expect(planUserSave({ active: false, role: "USER" }, { active: true, role: "ADMIN" })).toEqual([
      "enable",
      "profile",
      "role",
      "appAccess",
    ]);
  });

  it("disabling saves the edits first, then disables", () => {
    expect(planUserSave({ active: true, role: "USER" }, { active: false, role: "USER" })).toEqual([
      "profile",
      "appAccess",
      "disable",
    ]);
  });

  it("a person who stays disabled has nothing to save (everything is locked)", () => {
    expect(planUserSave({ active: false, role: "USER" }, { active: false, role: "USER" })).toEqual([]);
  });
});

describe("isUserFormLocked", () => {
  it("locks General/App access only for an existing person whose form says disabled", () => {
    expect(isUserFormLocked({ active: false }, { isCreateMode: false })).toBe(true);
    expect(isUserFormLocked({ active: true }, { isCreateMode: false })).toBe(false);
    expect(isUserFormLocked({ active: false }, { isCreateMode: true })).toBe(false);
  });
});

describe("runUserSave", () => {
  it("runs every step in order", async () => {
    const run = vi.fn().mockResolvedValue({ ok: true });

    await expect(runUserSave(["enable", "profile", "appAccess"], run)).resolves.toEqual({
      ok: true,
      done: ["enable", "profile", "appAccess"],
    });
    expect(run.mock.calls.map((call) => call[0])).toEqual(["enable", "profile", "appAccess"]);
  });

  it("stops at the first failure and reports what was already saved", async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, reason: "EMAIL_REQUIRED" });

    await expect(runUserSave(["enable", "profile", "appAccess"], run)).resolves.toEqual({
      ok: false,
      done: ["enable"],
      failedStep: "profile",
      reason: "EMAIL_REQUIRED",
    });
    expect(run).toHaveBeenCalledTimes(2);
  });
});
