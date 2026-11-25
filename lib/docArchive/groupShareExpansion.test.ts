import { describe, expect, it, vi } from "vitest";

// The real clients need DATABASE_URL / ARCHIVE_DATABASE_URL (Vitest loads no
// .env) — actionsForArchiveLevel is pure, so stub them out.
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/docArchive/client", () => ({ archive: {}, archivePrisma: {} }));

import { actionsForArchiveLevel } from "./groupShareExpansion";
import { ARCHIVE_ADMIN_ACTIONS, ARCHIVE_VIEWER_ACTIONS } from "./context";

describe("actionsForArchiveLevel", () => {
  it("gives an Admin the admin bundle", () => {
    expect(actionsForArchiveLevel("ADMIN", false)).toEqual(ARCHIVE_ADMIN_ACTIONS);
  });

  it("adds manage_permissions for an Admin when sharing rights are requested", () => {
    expect(actionsForArchiveLevel("ADMIN", true)).toEqual([...ARCHIVE_ADMIN_ACTIONS, "manage_permissions"]);
  });

  it("gives a Viewer view-only access", () => {
    expect(actionsForArchiveLevel("VIEWER", false)).toEqual(ARCHIVE_VIEWER_ACTIONS);
  });

  it("never gives a Viewer manage_permissions — they can't reach the sharing routes anyway", () => {
    expect(actionsForArchiveLevel("VIEWER", true)).toEqual(ARCHIVE_VIEWER_ACTIONS);
  });
});
