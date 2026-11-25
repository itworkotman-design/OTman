import { describe, expect, it, vi } from "vitest";

// The real clients need DATABASE_URL / ARCHIVE_DATABASE_URL (Vitest loads no
// .env) — actionsForArchiveLevel is pure, so stub them out.
vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/docArchive/client", () => ({ archive: {}, archivePrisma: {} }));

import { actionsForArchiveLevel } from "./groupShareExpansion";
import { ARCHIVE_ADMIN_ACTIONS, ARCHIVE_DEFAULT_ADMIN_ACTIONS, ARCHIVE_VIEWER_ACTIONS } from "./context";

describe("ARCHIVE_DEFAULT_ADMIN_ACTIONS", () => {
  it("is the admin bundle plus manage_permissions — admins can manage sharing by default", () => {
    expect(ARCHIVE_DEFAULT_ADMIN_ACTIONS).toEqual([...ARCHIVE_ADMIN_ACTIONS, "manage_permissions"]);
  });
});

describe("actionsForArchiveLevel", () => {
  it("always gives an Admin the full default bundle, sharing rights included", () => {
    expect(actionsForArchiveLevel("ADMIN")).toEqual(ARCHIVE_DEFAULT_ADMIN_ACTIONS);
  });

  it("gives a Viewer view-only access — never sharing rights", () => {
    expect(actionsForArchiveLevel("VIEWER")).toEqual(ARCHIVE_VIEWER_ACTIONS);
  });
});
