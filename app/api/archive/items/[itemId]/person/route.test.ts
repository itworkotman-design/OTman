import { beforeEach, describe, expect, it, vi } from "vitest";

// The Person card on a linked item: anyone who can open the item sees it (fødselsnummer masked); archive admins may
// show the number and save changes, which go to Accounting.

const mocks = vi.hoisted(() => ({
  requireArchiveMembership: vi.fn(),
  loadPersonCard: vi.fn(),
  savePersonCard: vi.fn(),
}));

vi.mock("@/lib/docArchive/route", () => ({ requireArchiveMembership: mocks.requireArchiveMembership }));
vi.mock("@/lib/docArchive/context", () => ({
  buildArchiveContext: (session: { userId: string }, membership: { companyId: string }) => ({
    userId: session.userId,
    companyId: membership.companyId,
    tenantId: membership.companyId,
    archiveModuleAccess: true,
  }),
}));
vi.mock("@/lib/docArchive/people/personCard", () => ({ loadPersonCard: mocks.loadPersonCard, savePersonCard: mocks.savePersonCard }));

import { AccountingPeopleError } from "@/lib/integrations/accounting/peopleClient";
import { GET, PATCH } from "./route";

const params = { params: Promise.resolve({ itemId: "item1" }) };
const member = (level: "ADMIN" | "VIEWER") => ({
  session: { userId: "u1" },
  membership: { companyId: "c1", role: "USER", permissions: ["ARCHIVE_VIEW"], appAccess: [{ module: "ARCHIVE", enabled: true, level }] },
});
const ctx = { userId: "u1", companyId: "c1", tenantId: "c1", archiveModuleAccess: true };
const CARD = { person: { id: "p1", name: "Arnis" }, nationalIdMasked: true, itemChanged: false };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireArchiveMembership.mockResolvedValue(member("ADMIN"));
  mocks.loadPersonCard.mockResolvedValue(CARD);
  mocks.savePersonCard.mockResolvedValue(CARD);
});

describe("GET /api/archive/items/:itemId/person", () => {
  const get = async (query = "") => (await GET(new Request(`http://localhost/api/archive/items/item1/person${query}`), params)) as Response;

  it("gives the card, with canEdit for archive admins", async () => {
    expect(await (await get()).json()).toEqual({ ok: true, card: CARD, canEdit: true });
    expect(mocks.loadPersonCard).toHaveBeenCalledWith(ctx, "item1", { reveal: false });
  });

  it("shows the fødselsnummer to archive admins only", async () => {
    await get("?reveal=1");
    expect(mocks.loadPersonCard).toHaveBeenLastCalledWith(ctx, "item1", { reveal: true });
    mocks.requireArchiveMembership.mockResolvedValue(member("VIEWER"));
    const viewer = await (await get("?reveal=1")).json();
    expect(mocks.loadPersonCard).toHaveBeenLastCalledWith(ctx, "item1", { reveal: false });
    expect(viewer.canEdit).toBe(false);
  });

  it("is card: null for an item with no person", async () => {
    mocks.loadPersonCard.mockResolvedValue(null);
    expect(await (await get()).json()).toEqual({ ok: true, card: null, canEdit: true });
  });

  it("is 503 with a message when Accounting can't be reached", async () => {
    mocks.loadPersonCard.mockRejectedValue(new AccountingPeopleError(503, "UNAVAILABLE", "Couldn't reach the accounting app."));
    const response = await get();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, reason: "ACCOUNTING_UNAVAILABLE", message: "Couldn't reach the accounting app." });
  });
});

describe("PATCH /api/archive/items/:itemId/person", () => {
  const patch = async (body: unknown) => (await PATCH(new Request("http://localhost/x", { method: "PATCH", body: JSON.stringify(body) }), params)) as Response;

  it("is for archive admins", async () => {
    await patch({ phone: "1" });
    expect(mocks.requireArchiveMembership).toHaveBeenCalledWith(expect.any(Request), { requireAdmin: true });
  });

  it("saves the details given, trimmed, with empty as cleared", async () => {
    expect(await (await patch({ name: " Arnis P. ", phone: "", invoiceEmail: null })).json()).toEqual({ ok: true, card: CARD });
    expect(mocks.savePersonCard).toHaveBeenCalledWith(ctx, "item1", { name: "Arnis P.", phone: null, invoiceEmail: null });
  });

  it("refuses unknown fields, a blank name and the type", async () => {
    for (const body of [{ type: "PARTNER_COMPANY" }, { name: "  " }, { email: 5 }, {}]) {
      expect((await patch(body)).status).toBe(400);
    }
    expect(mocks.savePersonCard).not.toHaveBeenCalled();
  });

  it("passes Accounting's refusals on with their message", async () => {
    mocks.savePersonCard.mockRejectedValue(new AccountingPeopleError(409, "NATIONAL_ID_TAKEN", "Kari already has this fødselsnummer"));
    const response = await patch({ nationalId: "05019312345" });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ ok: false, reason: "NATIONAL_ID_TAKEN", message: "Kari already has this fødselsnummer" });
  });

  it("is 404 for an item with no person", async () => {
    mocks.savePersonCard.mockResolvedValue(null);
    expect((await patch({ phone: "1" })).status).toBe(404);
  });
});
