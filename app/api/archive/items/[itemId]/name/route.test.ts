import { beforeEach, describe, expect, it, vi } from "vitest";

// Renaming an item. A person's item (ArchivePersonLink) is named after them, so renaming it renames the person in
// Accounting too. The item is renamed first (Archive checks the user may), and gets its old name back when Accounting
// can't take the new one.

const mocks = vi.hoisted(() => ({
  requireArchiveMembership: vi.fn(),
  renameItem: vi.fn(),
  readItem: vi.fn(),
  linkFindUnique: vi.fn(),
  updateAccountingPerson: vi.fn(),
}));

vi.mock("@/lib/docArchive/route", () => ({ requireArchiveMembership: mocks.requireArchiveMembership, archiveErrorStatus: () => 404 }));
vi.mock("@/lib/docArchive/client", () => ({ archive: { renameItem: mocks.renameItem, readItem: mocks.readItem } }));
vi.mock("@/lib/docArchive/context", () => ({
  buildArchiveContext: () => ({ userId: "u1", companyId: "c1", tenantId: "c1", archiveModuleAccess: true }),
}));
vi.mock("@/lib/db", () => ({ prisma: { archivePersonLink: { findUnique: mocks.linkFindUnique } } }));
vi.mock("@/lib/integrations/accounting/peopleClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/integrations/accounting/peopleClient")>()),
  updateAccountingPerson: mocks.updateAccountingPerson,
}));

import { AccountingPeopleError } from "@/lib/integrations/accounting/peopleClient";
import { PATCH } from "./route";

const rename = async (name: string) =>
  (await PATCH(new Request("http://localhost/x", { method: "PATCH", body: JSON.stringify({ name }) }), { params: Promise.resolve({ itemId: "item1" }) })) as Response;

describe("PATCH /api/archive/items/:itemId/name", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireArchiveMembership.mockResolvedValue({ session: { userId: "u1" }, membership: { companyId: "c1" } });
    mocks.renameItem.mockResolvedValue({ ok: true, value: { id: "item1", name: "New" } });
    mocks.readItem.mockResolvedValue({ ok: true, value: { id: "item1", name: "Arnis Pleskovskis" } });
    mocks.linkFindUnique.mockResolvedValue(null);
  });

  it("renames an ordinary item without asking Accounting", async () => {
    expect((await rename("New")).status).toBe(200);
    expect(mocks.updateAccountingPerson).not.toHaveBeenCalled();
  });

  it("renames the person in Accounting too", async () => {
    mocks.linkFindUnique.mockResolvedValue({ companyId: "c1", accountingPersonId: "p1" });
    expect((await rename("Arnis P. Pleskovskis")).status).toBe(200);
    expect(mocks.updateAccountingPerson).toHaveBeenCalledWith("p1", { name: "Arnis P. Pleskovskis" }, "u1");
    expect(mocks.renameItem).toHaveBeenCalled();
  });

  it("keeps the item's name when Accounting can't take the new one", async () => {
    mocks.linkFindUnique.mockResolvedValue({ companyId: "c1", accountingPersonId: "p1" });
    mocks.updateAccountingPerson.mockRejectedValue(new AccountingPeopleError(503, "UNAVAILABLE", "Couldn't reach the accounting app."));
    const response = await rename("Arnis P.");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, reason: "ACCOUNTING_UNAVAILABLE", message: "Couldn't reach the accounting app." });
    expect(mocks.renameItem).toHaveBeenLastCalledWith(expect.anything(), "item1", { name: "Arnis Pleskovskis" });
  });

  it("leaves Accounting alone when the user may not rename the item", async () => {
    mocks.linkFindUnique.mockResolvedValue({ companyId: "c1", accountingPersonId: "p1" });
    mocks.renameItem.mockResolvedValue({ ok: false, error: { category: "not_found", message: "nope" } });
    expect((await rename("Arnis P.")).status).toBe(404);
    expect(mocks.updateAccountingPerson).not.toHaveBeenCalled();
  });
});
