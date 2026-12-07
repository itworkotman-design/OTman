import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthEventType } from "@prisma/client";

const mocks = vi.hoisted(() => {
  return {
    hashInviteTokenMock: vi.fn(),
    findUniqueInviteMock: vi.fn(),
    findUniqueUserMock: vi.fn(),
    findUniqueMembershipMock: vi.fn(),
    transactionMock: vi.fn(),
    userCreateMock: vi.fn(),
    userUpdateMock: vi.fn(),
    membershipCreateMock: vi.fn(),
    membershipPriceListCreateMock: vi.fn(),
    membershipPriceListCreateManyMock: vi.fn(),
    membershipAppAccessCreateManyMock: vi.fn(),
    inviteUpdateMock: vi.fn(),
    hashPasswordMock: vi.fn(),
    createSessionMock: vi.fn(),
    logAuthEventMock: vi.fn(),
    grantOwnerFullAccessMock: vi.fn(),
    membershipDashboardSectionCreateManyMock: vi.fn(),
    membershipAccountingSectionCreateManyMock: vi.fn(),
  };
});

vi.mock("@/lib/users/ownerAccess", () => ({
  grantOwnerFullAccess: mocks.grantOwnerFullAccessMock,
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    invite: {
      findUnique: mocks.findUniqueInviteMock,
    },
    user: {
      findUnique: mocks.findUniqueUserMock,
    },
    membership: {
      findUnique: mocks.findUniqueMembershipMock,
    },
    $transaction: mocks.transactionMock,
  },
}));

vi.mock("@/lib/auth/inviteToken", () => ({
  hashInviteToken: mocks.hashInviteTokenMock,
}));

vi.mock("@/lib/auth/password", () => ({
  hashPassword: mocks.hashPasswordMock,
}));

vi.mock("@/lib/auth/createSession", () => ({
  createSession: mocks.createSessionMock,
}));

vi.mock("@/lib/auth/authEvent", () => ({
  logAuthEvent: mocks.logAuthEventMock,
}));

// The real module opens the archive DB client at import time, which throws
// without ARCHIVE_DATABASE_URL (Vitest doesn't load .env files).
vi.mock("@/lib/docArchive/roleSync", () => ({
  syncArchiveRoleAssignment: vi.fn().mockResolvedValue(undefined),
}));

import { acceptInvite } from "./inviteAccept";

describe("acceptInvite", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.hashInviteTokenMock.mockReturnValue("hashed-invite-token");

    mocks.findUniqueInviteMock.mockResolvedValue({
      id: "invite-1",
      companyId: "company-1",
      email: "InvitedUser@Example.com",
      role: "USER",
      status: "PENDING",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
      username: null,
      phoneNumber: null,
      address: null,
      description: null,
      logoPath: null,
      usernameDisplayColor: null,
      priceListId: null,
      permissions: [],
      appAccess: [],
    });

    mocks.findUniqueUserMock.mockResolvedValue(null);
    mocks.findUniqueMembershipMock.mockResolvedValue(null);

    mocks.userCreateMock.mockResolvedValue({
      id: "user-1",
    });

    mocks.membershipCreateMock.mockResolvedValue({
      id: "membership-1",
    });

    mocks.membershipPriceListCreateMock.mockResolvedValue({
      id: "membership-price-list-1",
    });

    mocks.membershipAppAccessCreateManyMock.mockResolvedValue({ count: 0 });

    mocks.inviteUpdateMock.mockResolvedValue({
      id: "invite-1",
    });

    mocks.transactionMock.mockImplementation(async (callback) => {
      return callback({
        user: {
          create: mocks.userCreateMock,
          update: mocks.userUpdateMock,
        },
        membership: {
          create: mocks.membershipCreateMock,
        },
        membershipPriceList: {
          create: mocks.membershipPriceListCreateMock,
          createMany: mocks.membershipPriceListCreateManyMock,
        },
        membershipAppAccess: {
          createMany: mocks.membershipAppAccessCreateManyMock,
        },
        membershipDashboardSection: {
          createMany: mocks.membershipDashboardSectionCreateManyMock,
        },
        membershipAccountingSection: {
          createMany: mocks.membershipAccountingSectionCreateManyMock,
        },
        invite: {
          update: mocks.inviteUpdateMock,
        },
      });
    });

    mocks.hashPasswordMock.mockResolvedValue("password-hash");

    mocks.createSessionMock.mockResolvedValue({
      sessionToken: "session-token",
      sessionExpiresAt: new Date("2030-02-01T00:00:00.000Z"),
    });

    mocks.logAuthEventMock.mockResolvedValue(undefined);
  });

  it("returns INVALID_INPUT when token is blank", async () => {
    const result = await acceptInvite({
      token: "   ",
      password: "valid-pass-123",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(result).toEqual({ ok: false, reason: "INVALID_INPUT" });
    expect(mocks.hashInviteTokenMock).not.toHaveBeenCalled();
    expect(mocks.findUniqueInviteMock).not.toHaveBeenCalled();
  });

  it("returns INVALID_INPUT when password is blank", async () => {
    const result = await acceptInvite({
      token: "plain-invite-token",
      password: "   ",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(result).toEqual({ ok: false, reason: "INVALID_INPUT" });
    expect(mocks.hashInviteTokenMock).not.toHaveBeenCalled();
    expect(mocks.findUniqueInviteMock).not.toHaveBeenCalled();
  });

  it("returns INVALID_INVITE when invite is not found", async () => {
    mocks.findUniqueInviteMock.mockResolvedValue(null);

    const result = await acceptInvite({
      token: "plain-invite-token",
      password: "valid-pass-123",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(result).toEqual({ ok: false, reason: "INVALID_INVITE" });
    expect(mocks.hashInviteTokenMock).toHaveBeenCalledWith(
      "plain-invite-token",
    );
    expect(mocks.findUniqueInviteMock).toHaveBeenCalledWith({
      where: {
        tokenHash: "hashed-invite-token",
      },
      select: {
        id: true,
        companyId: true,
        email: true,
        role: true,
        status: true,
        expiresAt: true,
        username: true,
        phoneNumber: true,
        address: true,
        description: true,
        logoPath: true,
        usernameDisplayColor: true,
        priceListId: true,
        warehouseEmail: true,
        mainPickupAddressId: true,
        priceListIds: true,
        dashboardSections: true,
        accountingSections: true,
        permissions: {
          select: {
            permission: true,
          },
        },
        appAccess: {
          select: {
            module: true,
            enabled: true,
            level: true,
          },
        },
      },
    });
    expect(mocks.findUniqueUserMock).not.toHaveBeenCalled();
    expect(mocks.transactionMock).not.toHaveBeenCalled();
  });

  it("returns INVALID_INVITE when invite is not pending", async () => {
    mocks.findUniqueInviteMock.mockResolvedValue({
      id: "invite-1",
      companyId: "company-1",
      email: "InvitedUser@Example.com",
      role: "USER",
      status: "REVOKED",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    });

    const result = await acceptInvite({
      token: "plain-invite-token",
      password: "valid-pass-123",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(result).toEqual({ ok: false, reason: "INVALID_INVITE" });
    expect(mocks.findUniqueUserMock).not.toHaveBeenCalled();
    expect(mocks.transactionMock).not.toHaveBeenCalled();
  });

  it("returns EXPIRED_INVITE when invite is expired", async () => {
    mocks.findUniqueInviteMock.mockResolvedValue({
      id: "invite-1",
      companyId: "company-1",
      email: "InvitedUser@Example.com",
      role: "USER",
      status: "PENDING",
      expiresAt: new Date("2000-01-01T00:00:00.000Z"),
    });

    const result = await acceptInvite({
      token: "plain-invite-token",
      password: "valid-pass-123",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(result).toEqual({ ok: false, reason: "EXPIRED_INVITE" });
    expect(mocks.findUniqueUserMock).not.toHaveBeenCalled();
    expect(mocks.transactionMock).not.toHaveBeenCalled();
  });

  it("creates user and membership, accepts invite, creates session, and logs INVITE_ACCEPTED for a new user", async () => {
    const result = await acceptInvite({
      token: " plain-invite-token ",
      password: "valid-pass-123",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(result).toEqual({
      ok: true,
      userId: "user-1",
      companyId: "company-1",
      sessionToken: "session-token",
      sessionExpiresAt: new Date("2030-02-01T00:00:00.000Z"),
    });

    expect(mocks.hashInviteTokenMock).toHaveBeenCalledWith(
      "plain-invite-token",
    );

    expect(mocks.findUniqueUserMock).toHaveBeenCalledWith({
      where: {
        email: "inviteduser@example.com",
      },
      select: {
        id: true,
        username: true,
        phoneNumber: true,
        address: true,
        description: true,
        logoPath: true,
        usernameDisplayColor: true,
        mainPickupAddressId: true,
      },
    });

    expect(mocks.findUniqueMembershipMock).not.toHaveBeenCalled();

    expect(mocks.hashPasswordMock).toHaveBeenCalledWith("valid-pass-123");

    expect(mocks.userCreateMock).toHaveBeenCalledWith({
      data: {
        email: "inviteduser@example.com",
        username: null,
        phoneNumber: null,
        address: null,
        description: null,
        logoPath: null,
        usernameDisplayColor: null,
        mainPickupAddressId: null,
        passwordHash: "password-hash",
        status: "ACTIVE",
      },
      select: {
        id: true,
      },
    });

    expect(mocks.membershipCreateMock).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        companyId: "company-1",
        role: "USER",
        status: "ACTIVE",
        warehouseEmail: null,
      },
      select: {
        id: true,
      },
    });

    expect(mocks.membershipPriceListCreateMock).not.toHaveBeenCalled();

    expect(mocks.membershipAppAccessCreateManyMock).toHaveBeenCalledWith({
      data: [
        { membershipId: "membership-1", module: "ARCHIVE", enabled: false, level: "VIEWER" },
        { membershipId: "membership-1", module: "BOOKING", enabled: false, level: "VIEWER" },
        { membershipId: "membership-1", module: "WEBSITE_EDITOR", enabled: false, level: "ADMIN" },
        { membershipId: "membership-1", module: "WEBSITE_ORDERS", enabled: false, level: "ADMIN" },
        { membershipId: "membership-1", module: "SCHEDULER", enabled: false, level: "ADMIN" },
        { membershipId: "membership-1", module: "USER_MANAGEMENT", enabled: false, level: "ADMIN" },
        { membershipId: "membership-1", module: "DASHBOARD", enabled: false, level: "ADMIN" },

        { membershipId: "membership-1", module: "ACCOUNTING", enabled: false, level: "ADMIN" },
      ],
    });

    expect(mocks.inviteUpdateMock).toHaveBeenCalledWith({
      where: {
        id: "invite-1",
      },
      data: {
        status: "ACCEPTED",
        acceptedAt: expect.any(Date),
      },
      select: {
        id: true,
      },
    });

    expect(mocks.createSessionMock).toHaveBeenCalledWith({
      userId: "user-1",
      activeCompanyId: "company-1",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(mocks.logAuthEventMock).toHaveBeenCalledWith({
      type: AuthEventType.INVITE_ACCEPTED,
      userId: "user-1",
      companyId: "company-1",
      email: "inviteduser@example.com",
      ip: "127.0.0.1",
      userAgent: "vitest",
      meta: {
        inviteId: "invite-1",
        role: "USER",
        priceListId: null,
        permissions: [],
      },
    });
  });

  it("an owner invite ends with every app and section on, whatever the invite stored", async () => {
    mocks.findUniqueInviteMock.mockResolvedValue({
      id: "invite-1",
      companyId: "company-1",
      email: "InvitedUser@Example.com",
      role: "OWNER",
      status: "PENDING",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
      username: null,
      phoneNumber: null,
      address: null,
      description: null,
      logoPath: null,
      usernameDisplayColor: null,
      priceListId: null,
      permissions: [],
      appAccess: [{ module: "ARCHIVE", enabled: false, level: "VIEWER" }],
    });

    const result = await acceptInvite({ token: "t", password: "valid-pass-123", ip: "127.0.0.1", userAgent: "vitest" });

    expect(result.ok).toBe(true);
    expect(mocks.grantOwnerFullAccessMock).toHaveBeenCalledWith(expect.anything(), "membership-1");
  });

  it("a non-owner invite doesn't get owner access", async () => {
    await acceptInvite({ token: "t", password: "valid-pass-123", ip: "127.0.0.1", userAgent: "vitest" });

    expect(mocks.grantOwnerFullAccessMock).not.toHaveBeenCalled();
  });

  it("an older invite with only its single price list still gets that list", async () => {
    mocks.findUniqueInviteMock.mockResolvedValue({
      id: "invite-1",
      companyId: "company-1",
      email: "InvitedUser@Example.com",
      role: "USER",
      status: "PENDING",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
      username: null,
      phoneNumber: null,
      address: null,
      description: null,
      logoPath: null,
      usernameDisplayColor: null,
      priceListId: "price-list-1",
      permissions: [],
      appAccess: [],
    });

    const result = await acceptInvite({
      token: "plain-invite-token",
      password: "valid-pass-123",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(result).toEqual({
      ok: true,
      userId: "user-1",
      companyId: "company-1",
      sessionToken: "session-token",
      sessionExpiresAt: new Date("2030-02-01T00:00:00.000Z"),
    });

    expect(mocks.membershipPriceListCreateManyMock).toHaveBeenCalledWith({
      data: [{ membershipId: "membership-1", priceListId: "price-list-1" }],
    });

    expect(mocks.logAuthEventMock).toHaveBeenCalledWith({
      type: AuthEventType.INVITE_ACCEPTED,
      userId: "user-1",
      companyId: "company-1",
      email: "inviteduser@example.com",
      ip: "127.0.0.1",
      userAgent: "vitest",
      meta: {
        inviteId: "invite-1",
        role: "USER",
        priceListId: "price-list-1",
        permissions: [],
      },
    });
  });

  it("uses existing user when invited email already belongs to a user", async () => {
    mocks.findUniqueUserMock.mockResolvedValue({
      id: "existing-user-1",
    });

    const result = await acceptInvite({
      token: "plain-invite-token",
      password: "valid-pass-123",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(result).toEqual({
      ok: true,
      userId: "existing-user-1",
      companyId: "company-1",
      sessionToken: "session-token",
      sessionExpiresAt: new Date("2030-02-01T00:00:00.000Z"),
    });

    expect(mocks.hashPasswordMock).toHaveBeenCalledWith("valid-pass-123");
    expect(mocks.userCreateMock).not.toHaveBeenCalled();

    expect(mocks.userUpdateMock).toHaveBeenCalledWith({
      where: {
        id: "existing-user-1",
      },
      data: {
        username: undefined,
        phoneNumber: undefined,
        address: undefined,
        description: undefined,
        logoPath: undefined,
        usernameDisplayColor: undefined,
        mainPickupAddressId: undefined,
        passwordHash: "password-hash",
        status: "ACTIVE",
      },
    });

    expect(mocks.membershipCreateMock).toHaveBeenCalledWith({
      data: {
        userId: "existing-user-1",
        companyId: "company-1",
        role: "USER",
        status: "ACTIVE",
        warehouseEmail: null,
      },
      select: {
        id: true,
      },
    });

    expect(mocks.membershipPriceListCreateMock).not.toHaveBeenCalled();

    expect(mocks.createSessionMock).toHaveBeenCalledWith({
      userId: "existing-user-1",
      activeCompanyId: "company-1",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });
  });

  it("returns EMAIL_ALREADY_MEMBER when user already has membership in invite company", async () => {
    mocks.findUniqueUserMock.mockResolvedValue({
      id: "existing-user-1",
    });

    mocks.findUniqueMembershipMock.mockResolvedValue({
      id: "membership-1",
    });

    const result = await acceptInvite({
      token: "plain-invite-token",
      password: "valid-pass-123",
      ip: "127.0.0.1",
      userAgent: "vitest",
    });

    expect(result).toEqual({ ok: false, reason: "EMAIL_ALREADY_MEMBER" });

    expect(mocks.hashPasswordMock).not.toHaveBeenCalled();
    expect(mocks.userCreateMock).not.toHaveBeenCalled();
    expect(mocks.membershipCreateMock).not.toHaveBeenCalled();
    expect(mocks.inviteUpdateMock).not.toHaveBeenCalled();
    expect(mocks.createSessionMock).not.toHaveBeenCalled();
    expect(mocks.logAuthEventMock).not.toHaveBeenCalled();
  });

  describe("dashboard and accounting sections", () => {
    const pendingInvite = (extra: Record<string, unknown>) => ({
      id: "invite-1",
      companyId: "company-1",
      email: "InvitedUser@Example.com",
      role: "ADMIN",
      status: "PENDING",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
      username: null,
      phoneNumber: null,
      address: null,
      description: null,
      logoPath: null,
      usernameDisplayColor: null,
      priceListId: null,
      permissions: [],
      appAccess: [
        { module: "BOOKING", enabled: true, level: "ADMIN" },
        { module: "ACCOUNTING", enabled: true, level: "ADMIN" },
      ],
      ...extra,
    });

    it("gives the person only the accounting sections the invite left on", async () => {
      const onlyInsurance = [
        { section: "FINANCE", enabled: false },
        { section: "INSURANCE", enabled: true },
        { section: "NOTES", enabled: false },
      ];
      mocks.findUniqueInviteMock.mockResolvedValue(pendingInvite({ accountingSections: onlyInsurance }));

      await acceptInvite({ token: "t", password: "valid-pass-123" });

      expect(mocks.membershipAccountingSectionCreateManyMock).toHaveBeenCalledWith({
        data: onlyInsurance.map((row) => ({ membershipId: "membership-1", ...row })),
      });
    });

    it("gives the person the dashboard sections the invite stored", async () => {
      const sections = [
        { section: "BOOKING_OVERVIEW", enabled: true },
        { section: "PEOPLE_ONLINE", enabled: false },
        { section: "REVIEWS", enabled: false },
        { section: "GDPR", enabled: true },
        { section: "QUICK_TASKS", enabled: true },
        { section: "CONVERSATIONS", enabled: false },
      ];
      mocks.findUniqueInviteMock.mockResolvedValue(pendingInvite({ dashboardSections: sections }));

      await acceptInvite({ token: "t", password: "valid-pass-123" });

      expect(mocks.membershipDashboardSectionCreateManyMock).toHaveBeenCalledWith({
        data: sections.map((row) => ({ membershipId: "membership-1", ...row })),
      });
    });

    it("an older invite without stored sections keeps the defaults (Conversations off without Booking)", async () => {
      mocks.findUniqueInviteMock.mockResolvedValue(
        pendingInvite({ appAccess: [{ module: "BOOKING", enabled: false, level: "VIEWER" }] }),
      );

      await acceptInvite({ token: "t", password: "valid-pass-123" });

      expect(mocks.membershipDashboardSectionCreateManyMock).toHaveBeenCalledWith({
        data: [{ membershipId: "membership-1", section: "CONVERSATIONS", enabled: false }],
      });
      expect(mocks.membershipAccountingSectionCreateManyMock).not.toHaveBeenCalled();
    });
  });

  it("gives the person every price list the invite chose", async () => {
    mocks.findUniqueInviteMock.mockResolvedValue({
      id: "invite-1",
      companyId: "company-1",
      email: "InvitedUser@Example.com",
      role: "USER",
      status: "PENDING",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
      username: null,
      phoneNumber: null,
      address: null,
      description: null,
      logoPath: null,
      usernameDisplayColor: null,
      priceListId: "price-list-1",
      priceListIds: ["price-list-1", "price-list-2"],
      permissions: [],
      appAccess: [],
    });

    await acceptInvite({ token: "t", password: "valid-pass-123" });

    expect(mocks.membershipPriceListCreateManyMock).toHaveBeenCalledWith({
      data: [
        { membershipId: "membership-1", priceListId: "price-list-1" },
        { membershipId: "membership-1", priceListId: "price-list-2" },
      ],
    });
  });
});
