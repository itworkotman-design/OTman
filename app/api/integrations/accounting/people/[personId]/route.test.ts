import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// The accounting app's side of a person's Archive item: their files (Finance users), one file's bytes, and "this person
// changed" so the item is renamed / moved to fit.

const mocks = vi.hoisted(() => ({
  listLinkedPersonFiles: vi.fn(),
  readLinkedPersonFile: vi.fn(),
  linkFindUnique: vi.fn(),
  getAccountingPerson: vi.fn(),
  syncLinkedItem: vi.fn(),
}));

vi.mock("@/lib/docArchive/people/accountingFiles", () => ({
  listLinkedPersonFiles: mocks.listLinkedPersonFiles,
  readLinkedPersonFile: mocks.readLinkedPersonFile,
}));
vi.mock("@/lib/db", () => ({ prisma: { archivePersonLink: { findUnique: mocks.linkFindUnique } } }));
vi.mock("@/lib/docArchive/people/sync", () => ({ syncLinkedItem: mocks.syncLinkedItem }));
vi.mock("@/lib/integrations/accounting/peopleClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/integrations/accounting/peopleClient")>()),
  getAccountingPerson: mocks.getAccountingPerson,
}));

import { AccountingPeopleError } from "@/lib/integrations/accounting/peopleClient";
import { GET as listFiles } from "./files/route";
import { GET as getFile } from "./files/[fileId]/route";
import { POST as sync } from "./sync/route";

const API_KEY = "accounting-key-with-at-least-32-characters";
const COMPANY_ID = "company-fixed";
const saved = { ...process.env };
const headers = (key = API_KEY) => ({ Authorization: `Bearer ${key}`, "X-Otman-Company-Id": COMPANY_ID });
const params = <P,>(p: P) => ({ params: Promise.resolve(p) });
const LINK = { id: "link1", companyId: COMPANY_ID, tenantId: COMPANY_ID, itemId: "item1", accountingPersonId: "p1", createdByUserId: "creator" };

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ACCOUNTING_API_KEY = API_KEY;
  process.env.OTMAN_API_COMPANY_ID = COMPANY_ID;
});
afterAll(() => {
  process.env = { ...saved };
});

describe("GET /api/integrations/accounting/people/:personId/files", () => {
  const call = (key?: string) => listFiles(new Request("http://localhost/x", { headers: headers(key) }), params({ personId: "p1" }));

  it("rejects a wrong key", async () => {
    expect((await call("wrong-key-wrong-key-wrong-key-wrong-key")).status).toBe(401);
    expect(mocks.listLinkedPersonFiles).not.toHaveBeenCalled();
  });

  it("gives the files, or linked: false", async () => {
    const files = { item: { id: "item1", name: "Arnis", path: "/dashboard/archive/1/7" }, sections: [] };
    mocks.listLinkedPersonFiles.mockResolvedValueOnce(files);
    expect(await (await call()).json()).toEqual({ ok: true, linked: true, ...files });
    expect(mocks.listLinkedPersonFiles).toHaveBeenCalledWith(COMPANY_ID, "p1");
    mocks.listLinkedPersonFiles.mockResolvedValueOnce(null);
    expect(await (await call()).json()).toEqual({ ok: true, linked: false });
  });
});

describe("GET /api/integrations/accounting/people/:personId/files/:fileId", () => {
  const call = () => getFile(new Request("http://localhost/x", { headers: headers() }), params({ personId: "p1", fileId: "f1" }));

  it("sends the bytes as a download", async () => {
    mocks.readLinkedPersonFile.mockResolvedValue({ fileName: "kontrakt æ.pdf", mimeType: "application/pdf", sizeBytes: 2, content: new Uint8Array([1, 2]) });
    const response = await call();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain("attachment;");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
    expect(mocks.readLinkedPersonFile).toHaveBeenCalledWith(COMPANY_ID, "p1", "f1");
  });

  it("is 404 for a file that isn't on the person's item", async () => {
    mocks.readLinkedPersonFile.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
  });
});

describe("POST /api/integrations/accounting/people/:personId/sync", () => {
  const call = (body: unknown = {}) =>
    sync(new Request("http://localhost/x", { method: "POST", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify(body) }), params({ personId: "p1" }));
  const person = { id: "p1", name: "Arnis P. Pleskovskis", type: "EMPLOYEE", active: false };

  it("renames / moves the item as the user who made the change", async () => {
    mocks.linkFindUnique.mockResolvedValue(LINK);
    mocks.getAccountingPerson.mockResolvedValue(person);
    mocks.syncLinkedItem.mockResolvedValue({ ok: true, renamed: true, moved: true });
    expect(await (await call({ otmanUserId: "u7" })).json()).toEqual({ ok: true, linked: true, renamed: true, moved: true });
    expect(mocks.getAccountingPerson).toHaveBeenCalledWith("p1", "u7");
    expect(mocks.syncLinkedItem).toHaveBeenCalledWith(LINK, person, ["u7"]);
  });

  it("is linked: false for someone not linked, and leaves other companies' links alone", async () => {
    mocks.linkFindUnique.mockResolvedValueOnce(null);
    expect(await (await call()).json()).toEqual({ ok: true, linked: false });
    mocks.linkFindUnique.mockResolvedValueOnce({ ...LINK, companyId: "other" });
    expect(await (await call()).json()).toEqual({ ok: true, linked: false });
    expect(mocks.syncLinkedItem).not.toHaveBeenCalled();
  });

  it("is 503 when Accounting can't be read back", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.linkFindUnique.mockResolvedValue(LINK);
    mocks.getAccountingPerson.mockRejectedValue(new AccountingPeopleError(503, "UNAVAILABLE", "down"));
    expect((await call()).status).toBe(503);
  });
});
