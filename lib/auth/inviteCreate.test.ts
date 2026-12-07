import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthEventType } from "@prisma/client";

const mocks = vi.hoisted(() => {
  return {
    getActiveMembershipMock: vi.fn(),
    transactionMock: vi.fn(),
    updateManyMock: vi.fn(),
    createMock: vi.fn(),
    inviteAppAccessCreateManyMock: vi.fn(),
    generateInviteTokenMock: vi.fn(),
    hashInviteTokenMock: vi.fn(),
    deliverInviteMock: vi.fn(),
    logAuthEventMock: vi.fn(),
    priceListFindManyMock: vi.fn(),
  };
});

vi.mock("@/lib/db", () => ({
  prisma: {
    $transaction: mocks.transactionMock,
    priceList: { findMany: mocks.priceListFindManyMock },
  },
}));

vi.mock("@/lib/auth/membership", () => ({
  getActiveMembership: mocks.getActiveMembershipMock,
}));

vi.mock("@/lib/auth/inviteToken", () => ({
  generateInviteToken: mocks.generateInviteTokenMock,
  hashInviteToken: mocks.hashInviteTokenMock,
}));

vi.mock("@/lib/auth/inviteDelivery", () => ({
  deliverInvite: mocks.deliverInviteMock,
}));

vi.mock("@/lib/auth/authEvent", () => ({
  logAuthEvent: mocks.logAuthEventMock,
}));

import { createInvite } from "./inviteCreate";

describe("createInvite", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.getActiveMembershipMock.mockResolvedValue({
      userId: "actor-1",
      companyId: "company-1",
      role: "OWNER",
      status: "ACTIVE",
      appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
    });

    mocks.generateInviteTokenMock.mockReturnValue("plain-invite-token");
    mocks.hashInviteTokenMock.mockReturnValue("hashed-invite-token");
    mocks.deliverInviteMock.mockResolvedValue(undefined);
    mocks.logAuthEventMock.mockResolvedValue(undefined);
    mocks.updateManyMock.mockResolvedValue({ count: 0 });
    mocks.createMock.mockResolvedValue({ id: "invite-1" });
    mocks.inviteAppAccessCreateManyMock.mockResolvedValue({ count: 0 });

    mocks.transactionMock.mockImplementation(async (callback) => {
      return callback({
        invite: {
          updateMany: mocks.updateManyMock,
          create: mocks.createMock,
        },
        inviteAppAccess: {
          createMany: mocks.inviteAppAccessCreateManyMock,
        },
        invitePermission: {
          createMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
      });
    });
  });

  it("returns INVALID_INPUT when actorUserId is blank", async () => {
    const result = await createInvite({
      actorUserId: "",
      companyId: "company-1",
      email: "user@example.com",
      role: "USER",
    });

    expect(result).toEqual({ ok: false, reason: "INVALID_INPUT" });
    expect(mocks.getActiveMembershipMock).not.toHaveBeenCalled();
    expect(mocks.transactionMock).not.toHaveBeenCalled();
  });

  it("returns INVALID_INPUT when companyId is blank", async () => {
    const result = await createInvite({
      actorUserId: "actor-1",
      companyId: "   ",
      email: "user@example.com",
      role: "USER",
    });

    expect(result).toEqual({ ok: false, reason: "INVALID_INPUT" });
    expect(mocks.getActiveMembershipMock).not.toHaveBeenCalled();
    expect(mocks.transactionMock).not.toHaveBeenCalled();
  });

  it("returns INVALID_INPUT when email is blank", async () => {
    const result = await createInvite({
      actorUserId: "actor-1",
      companyId: "company-1",
      email: "   ",
      role: "USER",
    });

    expect(result).toEqual({ ok: false, reason: "INVALID_INPUT" });
    expect(mocks.getActiveMembershipMock).not.toHaveBeenCalled();
    expect(mocks.transactionMock).not.toHaveBeenCalled();
  });

  it("returns INVALID_INPUT when role is invalid", async () => {
    const result = await createInvite({
      actorUserId: "actor-1",
      companyId: "company-1",
      email: "user@example.com",
      role: "NOPE",
    });

    expect(result).toEqual({ ok: false, reason: "INVALID_INPUT" });
    expect(mocks.getActiveMembershipMock).not.toHaveBeenCalled();
    expect(mocks.transactionMock).not.toHaveBeenCalled();
  });

  it("returns FORBIDDEN when actor has no active membership in company", async () => {
    mocks.getActiveMembershipMock.mockResolvedValue(null);

    const result = await createInvite({
      actorUserId: "actor-1",
      companyId: "company-1",
      email: "user@example.com",
      role: "USER",
    });

    expect(result).toEqual({ ok: false, reason: "FORBIDDEN" });

    expect(mocks.getActiveMembershipMock).toHaveBeenCalledWith({
      userId: "actor-1",
      companyId: "company-1",
    });

    expect(mocks.transactionMock).not.toHaveBeenCalled();
    expect(mocks.deliverInviteMock).not.toHaveBeenCalled();
    expect(mocks.logAuthEventMock).not.toHaveBeenCalled();
  });

  it("returns FORBIDDEN when actor role is USER", async () => {
    mocks.getActiveMembershipMock.mockResolvedValue({
      userId: "actor-1",
      companyId: "company-1",
      role: "USER",
      status: "ACTIVE",
      appAccess: [],
    });

    const result = await createInvite({
      actorUserId: "actor-1",
      companyId: "company-1",
      email: "user@example.com",
      role: "USER",
    });

    expect(result).toEqual({ ok: false, reason: "FORBIDDEN" });
    expect(mocks.transactionMock).not.toHaveBeenCalled();
    expect(mocks.deliverInviteMock).not.toHaveBeenCalled();
    expect(mocks.logAuthEventMock).not.toHaveBeenCalled();
  });

  it("returns FORBIDDEN when ADMIN tries to invite OWNER", async () => {
    mocks.getActiveMembershipMock.mockResolvedValue({
      userId: "actor-1",
      companyId: "company-1",
      role: "ADMIN",
      status: "ACTIVE",
      appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
    });

    const result = await createInvite({
      actorUserId: "actor-1",
      companyId: "company-1",
      email: "user@example.com",
      role: "OWNER",
    });

    expect(result).toEqual({ ok: false, reason: "FORBIDDEN" });
    expect(mocks.transactionMock).not.toHaveBeenCalled();
    expect(mocks.deliverInviteMock).not.toHaveBeenCalled();
    expect(mocks.logAuthEventMock).not.toHaveBeenCalled();
  });

  it("revokes prior pending invites, creates a new invite, delivers it, and logs INVITE_SENT", async () => {
    const result = await createInvite({
      actorUserId: "actor-1",
      companyId: "company-1",
      email: " Test@Example.com ",
      role: "ADMIN",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(result).toEqual({ ok: true });

    expect(mocks.generateInviteTokenMock).toHaveBeenCalledTimes(1);
    expect(mocks.hashInviteTokenMock).toHaveBeenCalledWith("plain-invite-token");

    expect(mocks.transactionMock).toHaveBeenCalledTimes(1);

    expect(mocks.updateManyMock).toHaveBeenCalledWith({
      where: {
        companyId: "company-1",
        email: "test@example.com",
        status: "PENDING",
      },
      data: {
        status: "REVOKED",
        revokedAt: expect.any(Date),
      },
    });

    expect(mocks.createMock).toHaveBeenCalledWith({
      data: {
        companyId: "company-1",
        email: "test@example.com",
        role: "ADMIN",
        status: "PENDING",
        tokenHash: "hashed-invite-token",
        expiresAt: expect.any(Date),
        createdByUserId: "actor-1",
        username: null,
        phoneNumber: null,
        address: null,
        description: null,
        logoPath: null,
        usernameDisplayColor: null,
        priceListId: null,
        priceListIds: [],
        warehouseEmail: null,
        dashboardSections: [],
      },
      select: {
        id: true,
      },
    });

    expect(mocks.inviteAppAccessCreateManyMock).toHaveBeenCalledWith({
      data: [
        { inviteId: "invite-1", module: "ARCHIVE", enabled: true, level: "ADMIN" },
        { inviteId: "invite-1", module: "BOOKING", enabled: true, level: "ADMIN" },
        { inviteId: "invite-1", module: "WEBSITE_EDITOR", enabled: true, level: "ADMIN" },
        { inviteId: "invite-1", module: "WEBSITE_ORDERS", enabled: true, level: "ADMIN" },
        { inviteId: "invite-1", module: "SCHEDULER", enabled: true, level: "ADMIN" },
        { inviteId: "invite-1", module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" },
        { inviteId: "invite-1", module: "DASHBOARD", enabled: true, level: "ADMIN" },

        { inviteId: "invite-1", module: "ACCOUNTING", enabled: false, level: "ADMIN" },
      ],
    });

    expect(mocks.deliverInviteMock).toHaveBeenCalledWith({
      email: "test@example.com",
      token: "plain-invite-token",
    });

    expect(mocks.logAuthEventMock).toHaveBeenCalledWith({
      type: AuthEventType.INVITE_SENT,
      userId: "actor-1",
      companyId: "company-1",
      email: "test@example.com",
      ip: "127.0.0.1",
      userAgent: "vitest",
      meta: {
        invitedEmail: "test@example.com",
        role: "ADMIN",
        username: null,
        phoneNumber: null,
        address: null,
        logoPath: null,
        usernameDisplayColor: null,
        priceListId: null,
        warehouseEmail: null,
        permissions: [],
      },
    });
  });

  describe("dashboard and accounting sections", () => {
    const allDashboardOn = [
      { section: "BOOKING_OVERVIEW", enabled: true },
      { section: "PEOPLE_ONLINE", enabled: true },
      { section: "REVIEWS", enabled: true },
      { section: "GDPR", enabled: true },
      { section: "QUICK_TASKS", enabled: true },
      { section: "CONVERSATIONS", enabled: true },
    ];
    const onlyInsurance = [
      { section: "FINANCE", enabled: false },
      { section: "INSURANCE", enabled: true },
      { section: "NOTES", enabled: false },
    ];
    const userAccess = (bookingEnabled: boolean) => [
      { module: "ARCHIVE", enabled: false, level: "VIEWER" },
      { module: "BOOKING", enabled: bookingEnabled, level: "ADMIN" },
      { module: "WEBSITE_EDITOR", enabled: false, level: "VIEWER" },
      { module: "WEBSITE_ORDERS", enabled: false, level: "VIEWER" },
      { module: "SCHEDULER", enabled: false, level: "VIEWER" },
      { module: "USER_MANAGEMENT", enabled: false, level: "VIEWER" },
      { module: "DASHBOARD", enabled: true, level: "VIEWER" },
      { module: "ACCOUNTING", enabled: true, level: "ADMIN" },
    ];

    it("stores the accounting sections an owner chose, so only those are on after accepting", async () => {
      await createInvite({
        actorUserId: "actor-1",
        companyId: "company-1",
        email: "user@example.com",
        role: "ADMIN",
        appAccess: userAccess(true),
        dashboardSections: allDashboardOn,
        accountingSections: onlyInsurance,
      });

      expect(mocks.createMock).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ dashboardSections: allDashboardOn, accountingSections: onlyInsurance }),
        }),
      );
    });

    it("turns off sections the person can't have (Conversations without Booking)", async () => {
      await createInvite({
        actorUserId: "actor-1",
        companyId: "company-1",
        email: "user@example.com",
        role: "ADMIN",
        appAccess: userAccess(false),
        dashboardSections: allDashboardOn,
      });

      const data = mocks.createMock.mock.calls[0][0].data;
      expect(data.dashboardSections).toContainEqual({ section: "CONVERSATIONS", enabled: false });
      expect(data.dashboardSections).toContainEqual({ section: "REVIEWS", enabled: true });
    });

    it("rejects an incomplete section set", async () => {
      const result = await createInvite({
        actorUserId: "actor-1",
        companyId: "company-1",
        email: "user@example.com",
        role: "USER",
        accountingSections: [{ section: "INSURANCE", enabled: true }],
      });

      expect(result).toEqual({ ok: false, reason: "INVALID_INPUT" });
      expect(mocks.transactionMock).not.toHaveBeenCalled();
    });

    it("ignores section choices from a non-owner user admin, like direct create", async () => {
      mocks.getActiveMembershipMock.mockResolvedValue({
        userId: "actor-1",
        companyId: "company-1",
        role: "ADMIN",
        status: "ACTIVE",
        appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
      });

      await createInvite({
        actorUserId: "actor-1",
        companyId: "company-1",
        email: "user@example.com",
        role: "USER",
        accountingSections: onlyInsurance,
      });

      const data = mocks.createMock.mock.calls[0][0].data;
      expect(data).not.toHaveProperty("accountingSections");
    });
  });

  describe("price lists", () => {
    it("stores every chosen price list, not just the first", async () => {
      mocks.priceListFindManyMock.mockResolvedValue([{ id: "pl-1" }, { id: "pl-2" }]);

      const result = await createInvite({
        actorUserId: "actor-1",
        companyId: "company-1",
        email: "user@example.com",
        role: "USER",
        priceListIds: ["pl-1", "pl-2"],
      });

      expect(result).toEqual({ ok: true });
      expect(mocks.createMock).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ priceListId: "pl-1", priceListIds: ["pl-1", "pl-2"] }),
        }),
      );
    });

    it("still accepts the old single priceListId", async () => {
      mocks.priceListFindManyMock.mockResolvedValue([{ id: "pl-1" }]);

      await createInvite({
        actorUserId: "actor-1",
        companyId: "company-1",
        email: "user@example.com",
        role: "USER",
        priceListId: "pl-1",
      });

      expect(mocks.createMock).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ priceListId: "pl-1", priceListIds: ["pl-1"] }),
        }),
      );
    });

    it("rejects a price list that doesn't exist", async () => {
      mocks.priceListFindManyMock.mockResolvedValue([{ id: "pl-1" }]);

      const result = await createInvite({
        actorUserId: "actor-1",
        companyId: "company-1",
        email: "user@example.com",
        role: "USER",
        priceListIds: ["pl-1", "missing"],
      });

      expect(result).toEqual({ ok: false, reason: "INVALID_INPUT" });
      expect(mocks.transactionMock).not.toHaveBeenCalled();
    });
  });
});
