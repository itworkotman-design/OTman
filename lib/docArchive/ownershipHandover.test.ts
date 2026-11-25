import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ prisma: {} }));
vi.mock("@/lib/docArchive/client", () => ({ archive: {}, archivePrisma: {} }));

import { pickCompanyOwner } from "./ownershipHandover";

const d = (iso: string) => new Date(iso);

describe("pickCompanyOwner", () => {
  it("picks the longest-standing company OWNER", () => {
    expect(
      pickCompanyOwner(
        [
          { userId: "o2", role: "OWNER", createdAt: d("2025-03-01") },
          { userId: "a1", role: "ADMIN", createdAt: d("2024-01-01") },
          { userId: "o1", role: "OWNER", createdAt: d("2025-01-01") },
        ],
        "leaving",
      ),
    ).toBe("o1");
  });

  it("never hands ownership back to the person losing it", () => {
    expect(
      pickCompanyOwner(
        [
          { userId: "o1", role: "OWNER", createdAt: d("2025-01-01") },
          { userId: "o2", role: "OWNER", createdAt: d("2025-03-01") },
        ],
        "o1",
      ),
    ).toBe("o2");
  });

  it("returns null when there's no other OWNER to hand over to", () => {
    expect(pickCompanyOwner([{ userId: "o1", role: "OWNER", createdAt: d("2025-01-01") }], "o1")).toBeNull();
    expect(pickCompanyOwner([{ userId: "a1", role: "ADMIN", createdAt: d("2025-01-01") }], "x")).toBeNull();
  });
});
