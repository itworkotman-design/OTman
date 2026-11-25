import { describe, expect, it } from "vitest";
import { planNewEntitySetup } from "./newEntitySetup";

const base = {
  kind: "folder" as const,
  id: "f1",
  creatorUserId: "me",
  tags: [] as string[],
  userIds: [] as string[],
  groupIds: [] as string[],
  status: "active" as const,
  ownerUserId: "me",
};

describe("planNewEntitySetup", () => {
  it("does nothing extra with all defaults", () => {
    expect(planNewEntitySetup(base)).toEqual([]);
  });

  it("adds tags, deduplicated case-insensitively and trimmed", () => {
    expect(planNewEntitySetup({ ...base, tags: [" Invoices ", "invoices", "2026", ""] })).toEqual([
      { method: "POST", path: "/api/archive/folders/f1/tags", body: { name: "Invoices" } },
      { method: "POST", path: "/api/archive/folders/f1/tags", body: { name: "2026" } },
    ]);
  });

  it("shares with coworkers and groups", () => {
    expect(planNewEntitySetup({ ...base, kind: "item", id: "i1", userIds: ["u1"], groupIds: ["g1"] })).toEqual([
      { method: "POST", path: "/api/archive/items/i1/permissions", body: { subjectType: "user", subjectId: "u1" } },
      { method: "POST", path: "/api/archive/items/i1/permissions", body: { subjectType: "role", subjectId: "g1" } },
    ]);
  });

  it("sets a non-default status", () => {
    expect(planNewEntitySetup({ ...base, status: "draft" })).toEqual([
      { method: "PATCH", path: "/api/archive/folders/f1/status", body: { status: "draft" } },
    ]);
  });

  it("hands ownership over LAST — after that the creator can no longer change access", () => {
    const steps = planNewEntitySetup({ ...base, tags: ["a"], userIds: ["u1"], status: "draft", ownerUserId: "u2" });
    expect(steps.at(-1)).toEqual({ method: "PATCH", path: "/api/archive/folders/f1/owner", body: { ownerUserId: "u2" } });
    expect(steps).toHaveLength(4);
  });

  it("doesn't share with the chosen owner separately (they get full access as owner)", () => {
    const steps = planNewEntitySetup({ ...base, userIds: ["u2", "u3"], ownerUserId: "u2" });
    expect(steps.filter((s) => s.path.endsWith("/permissions")).map((s) => s.body)).toEqual([{ subjectType: "user", subjectId: "u3" }]);
  });
});
