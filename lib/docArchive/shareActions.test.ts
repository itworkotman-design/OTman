import { describe, expect, it, vi } from "vitest";

// context.ts pulls in the archive client, which throws without
// ARCHIVE_DATABASE_URL (Vitest loads no .env).
vi.mock("@/lib/docArchive/client", () => ({ archive: {}, archivePrisma: {} }));
vi.mock("@/lib/db", () => ({ prisma: {} }));

import { ARCHIVE_DEFAULT_ADMIN_ACTIONS } from "@/lib/docArchive/context";
import { shareRuleActions } from "./shareActions";

describe("shareRuleActions", () => {
  it("blocks every action for a deny, even for a Viewer, so no inherited right survives", () => {
    expect(shareRuleActions({ effect: "deny", explicitActions: null, level: "VIEWER" })).toEqual(ARCHIVE_DEFAULT_ADMIN_ACTIONS);
    expect(shareRuleActions({ effect: "deny", explicitActions: null, level: "ADMIN" })).toEqual(ARCHIVE_DEFAULT_ADMIN_ACTIONS);
  });

  it("grants by Archive level for an allow", () => {
    expect(shareRuleActions({ effect: "allow", explicitActions: null, level: "VIEWER" })).toEqual(["view"]);
    expect(shareRuleActions({ effect: "allow", explicitActions: null, level: "ADMIN" })).toEqual(ARCHIVE_DEFAULT_ADMIN_ACTIONS);
  });

  it("uses explicit actions when the caller sends them", () => {
    expect(shareRuleActions({ effect: "deny", explicitActions: ["view"], level: "ADMIN" })).toEqual(["view"]);
  });
});
