import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthenticatedSessionMock: vi.fn(),
  membershipFindFirstMock: vi.fn(),
  orderFindManyMock: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedSession: mocks.getAuthenticatedSessionMock,
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    membership: { findFirst: mocks.membershipFindFirstMock },
    order: { findMany: mocks.orderFindManyMock },
  },
}));

import { GET } from "./route";

function request() {
  return new Request("http://localhost/api/dashboard/conversations");
}

function pendingOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: "order-1",
    displayId: 20001,
    orderNumber: "PO-1",
    customerName: "Kari Nordmann",
    customerLabel: "Elkjøp Lagunen",
    deliveryDate: "2026-12-10",
    status: "processing",
    isWebsiteOrder: false,
    unreadInboundEmailCount: 2,
    lastInboundEmailAt: new Date("2026-12-06T10:00:00.000Z"),
    emailMessages: [
      {
        direction: "INBOUND",
        status: "RECEIVED",
        subject: "Re: Order 20001 [OTMAN:abc]",
        bodyText: "Can you come earlier?\n\nOn Mon wrote:\n> old",
        bodyHtml: null,
        fromName: "Kari",
        fromEmail: "kari@example.com",
        createdAt: new Date("2026-12-06T10:00:00.000Z"),
      },
    ],
    ...overrides,
  };
}

const DASHBOARD = { module: "DASHBOARD", enabled: true, level: "ADMIN" };
const BOOKING = { module: "BOOKING", enabled: true, level: "ADMIN" };

function member(overrides: Record<string, unknown> = {}) {
  return { role: "ADMIN", appAccess: [DASHBOARD, BOOKING], dashboardSections: [], ...overrides };
}

describe("GET /api/dashboard/conversations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAuthenticatedSessionMock.mockResolvedValue({ userId: "user-1", activeCompanyId: "company-1" });
    mocks.membershipFindFirstMock.mockResolvedValue(member());
    mocks.orderFindManyMock.mockResolvedValue([]);
  });

  it("returns 401 without a session", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue(null);

    const res = await GET(request());

    expect(res.status).toBe(401);
    expect(mocks.orderFindManyMock).not.toHaveBeenCalled();
  });

  it("returns 409 without an active company", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({ userId: "user-1", activeCompanyId: null });

    const res = await GET(request());

    expect(res.status).toBe(409);
  });

  it("returns 403 for a plain USER (stores/subcontractors answer from their own order views)", async () => {
    mocks.membershipFindFirstMock.mockResolvedValue(member({ role: "USER" }));

    const res = await GET(request());

    expect(res.status).toBe(403);
    expect(mocks.orderFindManyMock).not.toHaveBeenCalled();
  });

  it("returns 403 when the Conversations switch is off for this person", async () => {
    mocks.membershipFindFirstMock.mockResolvedValue(
      member({ dashboardSections: [{ section: "CONVERSATIONS", enabled: false }] }),
    );

    expect((await GET(request())).status).toBe(403);
    expect(mocks.orderFindManyMock).not.toHaveBeenCalled();
  });

  it("returns 403 without the Booking app", async () => {
    mocks.membershipFindFirstMock.mockResolvedValue(member({ appAccess: [DASHBOARD, { ...BOOKING, enabled: false }] }));

    expect((await GET(request())).status).toBe(403);
  });

  it("returns 403 without the Dashboard app", async () => {
    mocks.membershipFindFirstMock.mockResolvedValue(member({ appAccess: [BOOKING] }));

    expect((await GET(request())).status).toBe(403);
  });

  it("returns 403 without an active membership in the company", async () => {
    mocks.membershipFindFirstMock.mockResolvedValue(null);

    const res = await GET(request());

    expect(res.status).toBe(403);
    expect(mocks.membershipFindFirstMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", companyId: "company-1", status: "ACTIVE" },
      }),
    );
  });

  it("queries only this company's orders that still need an email answer, newest first", async () => {
    await GET(request());

    const args = mocks.orderFindManyMock.mock.calls[0][0];
    expect(args.where).toEqual({
      companyId: "company-1",
      OR: [{ needsEmailAttention: true }, { unreadInboundEmailCount: { gt: 0 } }],
    });
    expect(args.orderBy).toEqual([{ lastInboundEmailAt: { sort: "desc", nulls: "last" } }, { displayId: "desc" }]);
    expect(args.select.emailMessages).toEqual(
      expect.objectContaining({ orderBy: { createdAt: "desc" }, take: 1 }),
    );
  });

  it("returns order details plus a cleaned preview of the latest message", async () => {
    mocks.membershipFindFirstMock.mockResolvedValue(member({ role: "OWNER" }));
    mocks.orderFindManyMock.mockResolvedValue([pendingOrder()]);

    const res = await GET(request());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({
      ok: true,
      conversations: [
        {
          orderId: "order-1",
          displayId: 20001,
          orderNumber: "PO-1",
          customer: "Kari Nordmann",
          store: "Elkjøp Lagunen",
          deliveryDate: "2026-12-10",
          status: "processing",
          isWebsiteOrder: false,
          unreadCount: 2,
          lastMessage: {
            direction: "INBOUND",
            failed: false,
            from: "Kari",
            subject: "Re: Order 20001",
            preview: "Can you come earlier?",
            at: "2026-12-06T10:00:00.000Z",
          },
        },
      ],
    });
  });

  it("flags a failed outbound send and copes with an order that has no stored message", async () => {
    mocks.orderFindManyMock.mockResolvedValue([
      pendingOrder({
        emailMessages: [
          {
            direction: "OUTBOUND",
            status: "FAILED",
            subject: "Order 20001",
            bodyText: "Email failed to send.",
            bodyHtml: null,
            fromName: null,
            fromEmail: "post@otman.no",
            createdAt: new Date("2026-12-06T11:00:00.000Z"),
          },
        ],
      }),
      pendingOrder({ id: "order-2", customerName: null, emailMessages: [] }),
    ]);

    const json = await (await GET(request())).json();

    expect(json.conversations[0].lastMessage).toEqual(
      expect.objectContaining({ direction: "OUTBOUND", failed: true, from: "post@otman.no" }),
    );
    expect(json.conversations[1].customer).toBe("Elkjøp Lagunen");
    expect(json.conversations[1].lastMessage).toBeNull();
  });
});
