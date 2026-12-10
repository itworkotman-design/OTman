import { beforeEach, describe, expect, it, vi } from "vitest";

// linkPerson — links a person in the accounting app to their one Archive item, merging their other items into it,
// moving it to the people folder and copying the email / fødselsnummer to Accounting.

const db = vi.hoisted(() => ({
  linkFindFirst: vi.fn(),
  linkCreate: vi.fn(),
  linkUpdate: vi.fn(),
  textFields: vi.fn(),
  reminders: vi.fn(),
  folders: vi.fn(),
}));
const archiveMock = vi.hoisted(() => ({
  readItem: vi.fn(),
  listFilesForItem: vi.fn(),
  downloadFile: vi.fn(),
  uploadFile: vi.fn(),
  setItemDates: vi.fn(),
  softDeleteItem: vi.fn(),
}));
const helpers = vi.hoisted(() => ({
  createContentSection: vi.fn(),
  assignFileToSection: vi.fn(),
  getFileDescriptionsMap: vi.fn(),
  setFileDescription: vi.fn(),
  moveItemToFolder: vi.fn(),
  clearDeletedEntity: vi.fn(),
  getAccountingPerson: vi.fn(),
  updateAccountingPerson: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    archivePersonLink: { findFirst: db.linkFindFirst, create: db.linkCreate, update: db.linkUpdate },
    archiveItemTextField: { findMany: db.textFields },
    archiveReminder: { updateMany: db.reminders },
    archivePeopleFolders: { findUnique: db.folders },
  },
}));
vi.mock("@/lib/docArchive/client", () => ({ archive: archiveMock }));
vi.mock("@/lib/docArchive/contentSections", () => ({
  createContentSection: helpers.createContentSection,
  assignFileToSection: helpers.assignFileToSection,
}));
vi.mock("@/lib/docArchive/fileDescriptions", () => ({
  getFileDescriptionsMap: helpers.getFileDescriptionsMap,
  setFileDescription: helpers.setFileDescription,
}));
vi.mock("@/lib/docArchive/moveItem", () => ({ moveItemToFolder: helpers.moveItemToFolder }));
vi.mock("@/lib/docArchive/resetArchiveEntity", () => ({ clearDeletedEntity: helpers.clearDeletedEntity }));
vi.mock("@/lib/integrations/accounting/peopleClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/integrations/accounting/peopleClient")>()),
  getAccountingPerson: helpers.getAccountingPerson,
  updateAccountingPerson: helpers.updateAccountingPerson,
}));

import { AccountingPeopleError } from "@/lib/integrations/accounting/peopleClient";
import { linkPerson } from "./link";

const ctx = { companyId: "c1", tenantId: "t1", userId: "u1" } as never;
const FNR = "01019010046";

const person = (over: Record<string, unknown> = {}) => ({
  id: "p1",
  name: "Arnis Pleskovskis",
  type: "EMPLOYEE",
  email: null,
  phone: null,
  nationalId: null,
  orgNumber: null,
  employeeNumber: 1,
  active: true,
  lastWorkingDay: null,
  ...over,
});
const item = (id: string, folderId: string, over: Record<string, unknown> = {}) => ({ id, folderId, name: `Item ${id}`, dueAt: null, expiresAt: null, ...over });
const items: Record<string, ReturnType<typeof item>> = {};

describe("linkPerson", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of Object.keys(items)) delete items[key];
    items.profile = item("profile", "fWorkers");
    items.contract = item("contract", "fContracts", { dueAt: new Date("2027-01-31T00:00:00Z") });

    helpers.getAccountingPerson.mockResolvedValue(person());
    helpers.updateAccountingPerson.mockResolvedValue(person());
    archiveMock.readItem.mockImplementation(async (_ctx: unknown, id: string) => (items[id] ? { ok: true, value: items[id] } : { ok: false, error: { category: "not_found" } }));
    db.linkFindFirst.mockResolvedValue(null);
    db.linkCreate.mockResolvedValue({ id: "link1" });
    db.folders.mockResolvedValue({ employeeFolderId: "fWorkers", partnerFolderId: "fSubs", inactiveFolderId: "fGone" });
    db.textFields.mockResolvedValue([
      { itemId: "profile", label: "<p>Email</p>", value: "<p>arnis@example.no</p>", order: 0 },
      { itemId: "profile", label: "<p>Fødselsnummer</p>", value: FNR, order: 1 },
    ]);
    helpers.createContentSection.mockResolvedValue({ id: "sContracts", type: "FILES", position: 3 });
    helpers.getFileDescriptionsMap.mockResolvedValue(new Map([["file1", "Signed 2026"]]));
    archiveMock.listFilesForItem.mockResolvedValue({ ok: true, value: [{ id: "file1", originalFileName: "contract.docx", mimeType: "application/docx" }] });
    archiveMock.downloadFile.mockResolvedValue({ ok: true, value: { content: new Uint8Array([1, 2]) } });
    archiveMock.uploadFile.mockResolvedValue({ ok: true, value: { id: "file1copy" } });
    archiveMock.setItemDates.mockResolvedValue({ ok: true });
    archiveMock.softDeleteItem.mockResolvedValue({ ok: true });
    helpers.moveItemToFolder.mockResolvedValue({ ok: true });
  });

  it("merges the contract item into the profile and copies the details to Accounting", async () => {
    const result = await linkPerson(ctx, { accountingPersonId: "p1", mainItemId: "profile", mergeItemIds: ["contract"] });

    expect(result).toEqual({ ok: true, notes: [] });
    expect(db.linkCreate).toHaveBeenCalledWith({ data: { companyId: "c1", tenantId: "t1", itemId: "profile", accountingPersonId: "p1", createdByUserId: "u1" } });
    expect(db.linkUpdate).toHaveBeenCalledWith({ where: { id: "link1" }, data: { contractsSectionId: "sContracts" } });
    expect(archiveMock.uploadFile).toHaveBeenCalledWith(ctx, {
      archiveItemId: "profile",
      originalFileName: "contract.docx",
      mimeType: "application/docx",
      content: new Uint8Array([1, 2]),
    });
    expect(helpers.assignFileToSection).toHaveBeenCalledWith("c1", "t1", "file1copy", "sContracts");
    expect(helpers.setFileDescription).toHaveBeenCalledWith("c1", "t1", "file1copy", "Signed 2026");
    expect(db.reminders).toHaveBeenCalledWith({
      where: { companyId: "c1", tenantId: "t1", entityKind: "ITEM", entityId: "contract" },
      data: { entityId: "profile" },
    });
    expect(archiveMock.setItemDates).toHaveBeenCalledWith(ctx, "profile", { dueAt: "2027-01-31T00:00:00.000Z", expiresAt: null });
    expect(archiveMock.softDeleteItem).toHaveBeenCalledWith(ctx, "contract");
    expect(helpers.clearDeletedEntity).toHaveBeenCalledWith(ctx, "item", "contract");
    // Already in the employee folder: stays.
    expect(helpers.moveItemToFolder).not.toHaveBeenCalled();
    expect(helpers.updateAccountingPerson).toHaveBeenCalledWith("p1", { email: "arnis@example.no", nationalId: FNR }, "u1");
  });

  it("moves a lone contract item to the people folder: the employee one, or the stopped-working one", async () => {
    db.textFields.mockResolvedValue([]);
    await linkPerson(ctx, { accountingPersonId: "p1", mainItemId: "contract", mergeItemIds: [] });
    expect(helpers.moveItemToFolder).toHaveBeenCalledWith(ctx, "contract", "fWorkers");
    expect(helpers.createContentSection).not.toHaveBeenCalled();

    helpers.getAccountingPerson.mockResolvedValue(person({ active: false }));
    await linkPerson(ctx, { accountingPersonId: "p1", mainItemId: "contract", mergeItemIds: [] });
    expect(helpers.moveItemToFolder).toHaveBeenLastCalledWith(ctx, "contract", "fGone");
  });

  it("keeps Accounting's details and says so when they differ", async () => {
    helpers.getAccountingPerson.mockResolvedValue(person({ email: "other@example.no", nationalId: "15038510190" }));
    const result = await linkPerson(ctx, { accountingPersonId: "p1", mainItemId: "profile", mergeItemIds: [] });
    expect(helpers.updateAccountingPerson).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: true,
      notes: [
        "The email in Archive differs from the one in Accounting. Accounting's is kept.",
        "The fødselsnummer in Archive differs from the one in Accounting. Accounting's is kept.",
      ],
    });
  });

  it("still copies the email when Accounting refuses the fødselsnummer", async () => {
    helpers.updateAccountingPerson
      .mockRejectedValueOnce(new AccountingPeopleError(409, "NATIONAL_ID_TAKEN", "Kari already has this fødselsnummer"))
      .mockResolvedValueOnce(person());
    const result = await linkPerson(ctx, { accountingPersonId: "p1", mainItemId: "profile", mergeItemIds: [] });
    expect(helpers.updateAccountingPerson).toHaveBeenLastCalledWith("p1", { email: "arnis@example.no" }, "u1");
    expect(result).toEqual({ ok: true, notes: ["The fødselsnummer wasn't copied to Accounting: Kari already has this fødselsnummer"] });
  });

  it("leaves an item as it was when a file can't be copied", async () => {
    archiveMock.downloadFile.mockResolvedValue({ ok: false, error: { message: "storage down" } });
    const result = await linkPerson(ctx, { accountingPersonId: "p1", mainItemId: "profile", mergeItemIds: ["contract"] });
    expect(archiveMock.softDeleteItem).not.toHaveBeenCalled();
    expect(db.reminders).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: true, notes: [expect.stringContaining('Copying the files from "Item contract" stopped (contract.docx: storage down)')] });
  });

  it("refuses a person or item that is already linked, a missing item, and the same item twice", async () => {
    db.linkFindFirst.mockResolvedValue({ accountingPersonId: "p1" });
    await expect(linkPerson(ctx, { accountingPersonId: "p1", mainItemId: "profile", mergeItemIds: [] })).resolves.toMatchObject({ ok: false, status: 409 });
    expect(db.linkCreate).not.toHaveBeenCalled();

    db.linkFindFirst.mockResolvedValue(null);
    await expect(linkPerson(ctx, { accountingPersonId: "p1", mainItemId: "gone", mergeItemIds: [] })).resolves.toMatchObject({ ok: false, status: 404 });
    await expect(linkPerson(ctx, { accountingPersonId: "p1", mainItemId: "profile", mergeItemIds: ["profile"] })).resolves.toMatchObject({ ok: false, status: 400 });
    expect(db.linkCreate).not.toHaveBeenCalled();
  });
});
