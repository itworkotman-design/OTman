import { beforeEach, describe, expect, it, vi } from "vitest";

// The Person card on a linked Archive item: the person's details, read and saved live in Accounting.

const db = vi.hoisted(() => ({ link: vi.fn(), folders: vi.fn() }));
const archiveMock = vi.hoisted(() => ({ readItem: vi.fn() }));
const client = vi.hoisted(() => ({ getAccountingPerson: vi.fn(), updateAccountingPerson: vi.fn() }));
const syncLinkedItem = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => ({
  prisma: { archivePersonLink: { findUnique: db.link }, archivePeopleFolders: { findUnique: db.folders } },
}));
vi.mock("@/lib/docArchive/client", () => ({ archive: archiveMock }));
vi.mock("@/lib/integrations/accounting/peopleClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/integrations/accounting/peopleClient")>()),
  ...client,
}));
vi.mock("@/lib/docArchive/moveItem", () => ({ moveItemToFolder: vi.fn() }));
const getItemCodes = vi.hoisted(() => vi.fn());
vi.mock("@/lib/docArchive/folderCodes", () => ({ getItemCodes }));
vi.mock("./sync", async (importOriginal) => ({ ...(await importOriginal<typeof import("./sync")>()), syncLinkedItem }));

import { loadPersonCard, maskNationalId, savePersonCard } from "./personCard";

const ctx = { companyId: "c1", tenantId: "c1", userId: "u1", archiveModuleAccess: true };
const LINK = { id: "link1", companyId: "c1", tenantId: "c1", itemId: "item1", accountingPersonId: "p1", createdByUserId: "creator" };
const FNR = "05019312345";
const person = (over: Record<string, unknown> = {}) => ({
  id: "p1",
  name: "Arnis Pleskovskis",
  type: "EMPLOYEE",
  email: "a@example.no",
  phone: null,
  nationalId: FNR,
  orgNumber: null,
  employeeNumber: 13,
  active: true,
  lastWorkingDay: null,
  ...over,
});

describe("maskNationalId", () => {
  it("shows the birth date only", () => {
    expect(maskNationalId(FNR)).toBe("050193 *****");
    expect(maskNationalId(null)).toBeNull();
  });
});

describe("loadPersonCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.link.mockResolvedValue(LINK);
    db.folders.mockResolvedValue({ employeeFolderId: "fWorkers", partnerFolderId: "fPartners", inactiveFolderId: "fGone" });
    archiveMock.readItem.mockResolvedValue({ ok: true, value: { id: "item1", name: "Arnis Pleskovskis", folderId: "fWorkers" } });
    client.getAccountingPerson.mockResolvedValue(person());
  });

  it("is null for an item that isn't linked, or one this user can't open", async () => {
    db.link.mockResolvedValueOnce(null);
    await expect(loadPersonCard(ctx, "item1", { reveal: false })).resolves.toBeNull();
    archiveMock.readItem.mockResolvedValueOnce({ ok: false, error: { category: "not_found" } });
    await expect(loadPersonCard(ctx, "item1", { reveal: false })).resolves.toBeNull();
    expect(client.getAccountingPerson).not.toHaveBeenCalled();
  });

  it("masks the fødselsnummer unless asked to show it", async () => {
    const masked = await loadPersonCard(ctx, "item1", { reveal: false });
    expect(masked).toMatchObject({ person: { nationalId: "050193 *****" }, nationalIdMasked: true, itemChanged: false, itemPath: null });
    const shown = await loadPersonCard(ctx, "item1", { reveal: true });
    expect(shown).toMatchObject({ person: { nationalId: FNR }, nationalIdMasked: false });
    expect(client.getAccountingPerson).toHaveBeenCalledWith("p1", "u1");
    expect(syncLinkedItem).not.toHaveBeenCalled();
  });

  it("puts the item in step when Accounting changed the person", async () => {
    client.getAccountingPerson.mockResolvedValue(person({ active: false }));
    syncLinkedItem.mockResolvedValue({ ok: true, renamed: false, moved: true });
    archiveMock.readItem
      .mockResolvedValueOnce({ ok: true, value: { id: "item1", name: "Arnis Pleskovskis", folderId: "fWorkers" } })
      .mockResolvedValueOnce({ ok: true, value: { id: "item1", name: "Arnis Pleskovskis", folderId: "fGone" } });
    getItemCodes.mockResolvedValue(new Map([["item1", "1.4F.2"]]));
    // Moved: the page goes to the item's new address.
    await expect(loadPersonCard(ctx, "item1", { reveal: false })).resolves.toMatchObject({ itemChanged: true, itemPath: "/dashboard/archive/1/4F/2" });
    expect(getItemCodes).toHaveBeenCalledWith("c1", "c1", [{ id: "item1", folderId: "fGone" }]);
    expect(syncLinkedItem).toHaveBeenCalledWith(LINK, expect.objectContaining({ active: false }), ["u1"]);
  });
});

describe("savePersonCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.link.mockResolvedValue(LINK);
    db.folders.mockResolvedValue(null);
    archiveMock.readItem.mockResolvedValue({ ok: true, value: { id: "item1", name: "Arnis Pleskovskis", folderId: "fWorkers" } });
    syncLinkedItem.mockResolvedValue({ ok: true, renamed: true, moved: false });
  });

  it("saves in Accounting and renames the item with the person", async () => {
    client.updateAccountingPerson.mockResolvedValue(person({ name: "Arnis P. Pleskovskis" }));
    const card = await savePersonCard(ctx, "item1", { name: "Arnis P. Pleskovskis", phone: "+47 400 00 000" });
    expect(client.updateAccountingPerson).toHaveBeenCalledWith("p1", { name: "Arnis P. Pleskovskis", phone: "+47 400 00 000" }, "u1");
    expect(syncLinkedItem).toHaveBeenCalledWith(LINK, expect.objectContaining({ name: "Arnis P. Pleskovskis" }), ["u1"]);
    expect(card).toMatchObject({ person: { name: "Arnis P. Pleskovskis", nationalId: "050193 *****" }, itemChanged: true });
  });

  it("is null for an item that isn't linked", async () => {
    db.link.mockResolvedValueOnce(null);
    await expect(savePersonCard(ctx, "item1", { phone: null })).resolves.toBeNull();
    expect(client.updateAccountingPerson).not.toHaveBeenCalled();
  });
});
