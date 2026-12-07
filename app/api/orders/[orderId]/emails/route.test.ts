import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthenticatedSessionMock: vi.fn(),
  orderFindFirstMock: vi.fn(),
  orderUpdateMock: vi.fn(),
  membershipFindFirstMock: vi.fn(),
  logOrderEmailHistoryMock: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedSession: mocks.getAuthenticatedSessionMock,
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    order: { findFirst: mocks.orderFindFirstMock, update: mocks.orderUpdateMock },
    membership: { findFirst: mocks.membershipFindFirstMock },
  },
}));

vi.mock("@/lib/email/sendGmailEmail", () => ({
  getGmailErrorDebug: vi.fn(),
  isGmailOAuthScopeMissing: vi.fn(),
  REQUIRED_GMAIL_SCOPES: [],
  sendGmailEmail: vi.fn(),
}));

vi.mock("@/lib/orders/orderEmailHistory", () => ({
  logOrderEmailHistory: mocks.logOrderEmailHistoryMock,
}));

import { PATCH } from "./route";

function patch() {
  return PATCH(new Request("http://localhost/api/orders/order-1/emails", { method: "PATCH" }), {
    params: Promise.resolve({ orderId: "order-1" }),
  });
}

describe("PATCH /api/orders/[orderId]/emails (mark conversation complete)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAuthenticatedSessionMock.mockResolvedValue({ userId: "user-1", activeCompanyId: "company-1" });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      needsEmailAttention: true,
      unreadInboundEmailCount: 2,
    });
    mocks.orderUpdateMock.mockResolvedValue({});
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      user: { username: "Kari", email: "kari@example.com" },
    });
  });

  it("clears the attention flags and logs who completed it in the order history", async () => {
    const res = await patch();

    expect(res.status).toBe(200);
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: { needsEmailAttention: false, unreadInboundEmailCount: 0 },
    });
    expect(mocks.logOrderEmailHistoryMock).toHaveBeenCalledWith(expect.anything(), {
      orderId: "order-1",
      companyId: "company-1",
      event: {
        kind: "completed",
        actor: { membershipId: "membership-1", name: "Kari", email: "kari@example.com", source: "USER" },
        unreadCount: 2,
      },
    });
  });

  it("doesn't log anything when there was nothing pending", async () => {
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      needsEmailAttention: false,
      unreadInboundEmailCount: 0,
    });

    const res = await patch();

    expect(res.status).toBe(200);
    expect(mocks.logOrderEmailHistoryMock).not.toHaveBeenCalled();
  });

  it("returns 404 for an order outside the active company", async () => {
    mocks.orderFindFirstMock.mockResolvedValue(null);

    const res = await patch();

    expect(res.status).toBe(404);
    expect(mocks.orderUpdateMock).not.toHaveBeenCalled();
  });
});
