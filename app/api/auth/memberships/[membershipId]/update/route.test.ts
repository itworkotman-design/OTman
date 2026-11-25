import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  return {
    getAuthenticatedSessionMock: vi.fn(),
    getActiveMembershipMock: vi.fn(),
    findUniqueMock: vi.fn(),
    userFindUniqueMock: vi.fn(),
    userUpdateMock: vi.fn(),
    userCountMock: vi.fn(),
    inviteCountMock: vi.fn(),
    membershipPermissionDeleteManyMock: vi.fn(),
    membershipPermissionCreateManyMock: vi.fn(),
    membershipUpdateMock: vi.fn(),
    membershipPriceListDeleteManyMock: vi.fn(),
    membershipPriceListCreateManyMock: vi.fn(),
    deleteAttachmentFromS3Mock: vi.fn(),
    isS3StoragePathMock: vi.fn(),
  };
});

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedSession: mocks.getAuthenticatedSessionMock,
}));

vi.mock("@/lib/auth/membership", () => ({
  getActiveMembership: mocks.getActiveMembershipMock,
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    membership: {
      findUnique: mocks.findUniqueMock,
      update: mocks.membershipUpdateMock,
    },
    user: {
      findUnique: mocks.userFindUniqueMock,
      update: mocks.userUpdateMock,
      count: mocks.userCountMock,
    },
    invite: {
      count: mocks.inviteCountMock,
    },
    membershipPermission: {
      deleteMany: mocks.membershipPermissionDeleteManyMock,
      createMany: mocks.membershipPermissionCreateManyMock,
    },
    membershipPriceList: {
      deleteMany: mocks.membershipPriceListDeleteManyMock,
      createMany: mocks.membershipPriceListCreateManyMock,
    },
  },
}));

vi.mock("@/lib/orders/orderAttachmentStorage", () => ({
  deleteAttachmentFromS3: mocks.deleteAttachmentFromS3Mock,
  isS3StoragePath: mocks.isS3StoragePathMock,
}));

import { PATCH } from "./route";

describe("PATCH /api/auth/memberships/[membershipId]/update", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.userUpdateMock.mockResolvedValue({
      id: "u2",
      email: "updated@example.com",
      username: "updateduser",
      phoneNumber: "12345678",
      address: "Karl Johans gate 1, Oslo",
      description: "Updated description",
      logoPath: "/uploads/user-logos/u2/logo.webp",
      usernameDisplayColor: "#112233",
      status: "ACTIVE",
    });

    mocks.userFindUniqueMock.mockResolvedValue({
      logoPath: "/uploads/user-logos/u2/old-logo.webp",
    });
    mocks.isS3StoragePathMock.mockReturnValue(false);
    mocks.userCountMock.mockResolvedValue(0);
    mocks.inviteCountMock.mockResolvedValue(0);
    mocks.membershipPermissionDeleteManyMock.mockResolvedValue({ count: 0 });
    mocks.membershipPermissionCreateManyMock.mockResolvedValue({ count: 0 });
    mocks.membershipPriceListDeleteManyMock.mockResolvedValue({ count: 0 });
    mocks.membershipPriceListCreateManyMock.mockResolvedValue({ count: 0 });
  });

  it("returns 401 and UNAUTHORIZED when no session exists", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue(null);

    const req = new Request("http://localhost/api/auth/memberships/m2/update", {
      method: "PATCH",
      body: JSON.stringify({
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        description: "Updated description",
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ membershipId: "m2" }),
    });

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "UNAUTHORIZED",
    });

    expect(mocks.findUniqueMock).not.toHaveBeenCalled();
    expect(mocks.userUpdateMock).not.toHaveBeenCalled();
  });

  it("returns 409 and TENANT_SELECTION_REQUIRED when session has no activeCompanyId", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      sessionId: "session-1",
      userId: "u1",
      email: "owner@example.com",
      userStatus: "ACTIVE",
      activeCompanyId: null,
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    });

    const req = new Request("http://localhost/api/auth/memberships/m2/update", {
      method: "PATCH",
      body: JSON.stringify({
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        description: "Updated description",
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ membershipId: "m2" }),
    });

    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "TENANT_SELECTION_REQUIRED",
    });

    expect(mocks.getActiveMembershipMock).not.toHaveBeenCalled();
    expect(mocks.findUniqueMock).not.toHaveBeenCalled();
    expect(mocks.userUpdateMock).not.toHaveBeenCalled();
  });

  it("returns 403 and FORBIDDEN when actor has no active membership", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      sessionId: "session-1",
      userId: "u1",
      email: "admin@example.com",
      userStatus: "ACTIVE",
      activeCompanyId: "c1",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    });

    mocks.getActiveMembershipMock.mockResolvedValue(null);

    const req = new Request("http://localhost/api/auth/memberships/m2/update", {
      method: "PATCH",
      body: JSON.stringify({
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        description: "Updated description",
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ membershipId: "m2" }),
    });

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "FORBIDDEN",
    });

    expect(mocks.findUniqueMock).not.toHaveBeenCalled();
    expect(mocks.userUpdateMock).not.toHaveBeenCalled();
  });

  it("returns 403 and FORBIDDEN when actor role is USER", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      sessionId: "session-1",
      userId: "u1",
      email: "user@example.com",
      userStatus: "ACTIVE",
      activeCompanyId: "c1",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    });

    mocks.getActiveMembershipMock.mockResolvedValue({
      userId: "u1",
      companyId: "c1",
      role: "USER",
      status: "ACTIVE",
      permissions: [],
    appAccess: [],
    });

    const req = new Request("http://localhost/api/auth/memberships/m2/update", {
      method: "PATCH",
      body: JSON.stringify({
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        description: "Updated description",
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ membershipId: "m2" }),
    });

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "FORBIDDEN",
    });

    expect(mocks.findUniqueMock).not.toHaveBeenCalled();
    expect(mocks.userUpdateMock).not.toHaveBeenCalled();
  });

  it("returns 404 and NOT_FOUND when target membership does not exist", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      sessionId: "session-1",
      userId: "u1",
      email: "owner@example.com",
      userStatus: "ACTIVE",
      activeCompanyId: "c1",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    });

    mocks.getActiveMembershipMock.mockResolvedValue({
      userId: "u1",
      companyId: "c1",
      role: "OWNER",
      status: "ACTIVE",
      permissions: [],
    appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
    });

    mocks.findUniqueMock.mockResolvedValue(null);

    const req = new Request("http://localhost/api/auth/memberships/m2/update", {
      method: "PATCH",
      body: JSON.stringify({
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        description: "Updated description",
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ membershipId: "m2" }),
    });

    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "NOT_FOUND",
    });

    expect(mocks.userUpdateMock).not.toHaveBeenCalled();
  });

  it("returns 404 and NOT_FOUND when target membership belongs to another company", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      sessionId: "session-1",
      userId: "u1",
      email: "owner@example.com",
      userStatus: "ACTIVE",
      activeCompanyId: "c1",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    });

    mocks.getActiveMembershipMock.mockResolvedValue({
      userId: "u1",
      companyId: "c1",
      role: "OWNER",
      status: "ACTIVE",
      permissions: [],
    appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
    });

    mocks.findUniqueMock.mockResolvedValue({
      id: "m2",
      role: "USER",
      status: "ACTIVE",
      companyId: "c2",
      userId: "u2",
    });

    const req = new Request("http://localhost/api/auth/memberships/m2/update", {
      method: "PATCH",
      body: JSON.stringify({
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        description: "Updated description",
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ membershipId: "m2" }),
    });

    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "NOT_FOUND",
    });

    expect(mocks.userUpdateMock).not.toHaveBeenCalled();
  });

  it("returns 403 and FORBIDDEN when ADMIN tries to update OWNER membership", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      sessionId: "session-1",
      userId: "u1",
      email: "admin@example.com",
      userStatus: "ACTIVE",
      activeCompanyId: "c1",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    });

    mocks.getActiveMembershipMock.mockResolvedValue({
      userId: "u1",
      companyId: "c1",
      role: "ADMIN",
      status: "ACTIVE",
      permissions: [],
    appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
    });

    mocks.findUniqueMock.mockResolvedValue({
      id: "m2",
      role: "OWNER",
      status: "ACTIVE",
      companyId: "c1",
      userId: "u2",
    });

    const req = new Request("http://localhost/api/auth/memberships/m2/update", {
      method: "PATCH",
      body: JSON.stringify({
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        description: "Updated description",
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ membershipId: "m2" }),
    });

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "FORBIDDEN",
    });

    expect(mocks.userUpdateMock).not.toHaveBeenCalled();
  });

  it("returns 200 and updates the related user for OWNER", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      sessionId: "session-1",
      userId: "u1",
      email: "owner@example.com",
      userStatus: "ACTIVE",
      activeCompanyId: "c1",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    });

    mocks.getActiveMembershipMock.mockResolvedValue({
      userId: "u1",
      companyId: "c1",
      role: "OWNER",
      status: "ACTIVE",
      permissions: [],
    appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
    });

    mocks.findUniqueMock.mockResolvedValue({
      id: "m2",
      role: "USER",
      status: "ACTIVE",
      companyId: "c1",
      userId: "u2",
    });

    const req = new Request("http://localhost/api/auth/memberships/m2/update", {
      method: "PATCH",
      body: JSON.stringify({
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        address: "Karl Johans gate 1, Oslo",
        description: "Updated description",
        logoPath: "/uploads/user-logos/u2/logo.webp",
        usernameDisplayColor: "#112233",
        warehouseEmail: "warehouse@example.com",
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ membershipId: "m2" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      user: {
        id: "u2",
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        address: "Karl Johans gate 1, Oslo",
        description: "Updated description",
        logoPath: "/uploads/user-logos/u2/logo.webp",
        usernameDisplayColor: "#112233",
        status: "ACTIVE",
      },
    });

    expect(mocks.userUpdateMock).toHaveBeenCalledWith({
      where: { id: "u2" },
      data: {
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        address: "Karl Johans gate 1, Oslo",
        description: "Updated description",
        logoPath: "/uploads/user-logos/u2/logo.webp",
        usernameDisplayColor: "#112233",
      },
      select: {
        id: true,
        email: true,
        username: true,
        phoneNumber: true,
        address: true,
        description: true,
        logoPath: true,
        usernameDisplayColor: true,
        status: true,
      },
    });

    expect(mocks.membershipUpdateMock).toHaveBeenCalledWith({
      where: { id: "m2" },
      data: {
        warehouseEmail: "warehouse@example.com",
      },
    });

    expect(mocks.membershipPriceListDeleteManyMock).toHaveBeenCalledWith({
      where: { membershipId: "m2" },
    });

    expect(mocks.membershipPriceListCreateManyMock).not.toHaveBeenCalled();

    expect(mocks.membershipPermissionDeleteManyMock).not.toHaveBeenCalled();
    expect(mocks.membershipPermissionCreateManyMock).not.toHaveBeenCalled();
  });

  it("returns 200 and updates the related user for ADMIN editing USER", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      sessionId: "session-1",
      userId: "u1",
      email: "admin@example.com",
      userStatus: "ACTIVE",
      activeCompanyId: "c1",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    });

    mocks.getActiveMembershipMock.mockResolvedValue({
      userId: "u1",
      companyId: "c1",
      role: "ADMIN",
      status: "ACTIVE",
      permissions: [],
    appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
    });

    mocks.findUniqueMock.mockResolvedValue({
      id: "m2",
      role: "USER",
      status: "ACTIVE",
      companyId: "c1",
      userId: "u2",
    });

    const req = new Request("http://localhost/api/auth/memberships/m2/update", {
      method: "PATCH",
      body: JSON.stringify({
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        address: "Karl Johans gate 1, Oslo",
        description: "Updated description",
        logoPath: "/uploads/user-logos/u2/logo.webp",
        usernameDisplayColor: "#112233",
        warehouseEmail: "",
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ membershipId: "m2" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      user: {
        id: "u2",
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        address: "Karl Johans gate 1, Oslo",
        description: "Updated description",
        logoPath: "/uploads/user-logos/u2/logo.webp",
        usernameDisplayColor: "#112233",
        status: "ACTIVE",
      },
    });

    expect(mocks.userUpdateMock).toHaveBeenCalledWith({
      where: { id: "u2" },
      data: {
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        address: "Karl Johans gate 1, Oslo",
        description: "Updated description",
        logoPath: "/uploads/user-logos/u2/logo.webp",
        usernameDisplayColor: "#112233",
      },
      select: {
        id: true,
        email: true,
        username: true,
        phoneNumber: true,
        address: true,
        description: true,
        logoPath: true,
        usernameDisplayColor: true,
        status: true,
      },
    });

    expect(mocks.membershipPermissionDeleteManyMock).not.toHaveBeenCalled();
    expect(mocks.membershipPermissionCreateManyMock).not.toHaveBeenCalled();

    expect(mocks.membershipUpdateMock).toHaveBeenCalledWith({
      where: { id: "m2" },
      data: {
        warehouseEmail: null,
      },
    });

    expect(mocks.membershipPriceListDeleteManyMock).toHaveBeenCalledWith({
      where: { membershipId: "m2" },
    });

    expect(mocks.membershipPriceListCreateManyMock).not.toHaveBeenCalled();
  });

  describe("previous logo cleanup", () => {
    function setupOwnerEditingUser() {
      mocks.getAuthenticatedSessionMock.mockResolvedValue({
        sessionId: "session-1",
        userId: "u1",
        email: "owner@example.com",
        userStatus: "ACTIVE",
        activeCompanyId: "c1",
        expiresAt: new Date("2030-01-01T00:00:00.000Z"),
      });
      mocks.getActiveMembershipMock.mockResolvedValue({
        userId: "u1",
        companyId: "c1",
        role: "OWNER",
        status: "ACTIVE",
        permissions: [],
        appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
      });
      mocks.findUniqueMock.mockResolvedValue({
        id: "m2",
        role: "USER",
        status: "ACTIVE",
        companyId: "c1",
        userId: "u2",
      });
      mocks.isS3StoragePathMock.mockReturnValue(true);
      mocks.userFindUniqueMock.mockResolvedValue({
        logoPath: "s3://orders/user-logos/u1/shared.svg",
      });
      mocks.deleteAttachmentFromS3Mock.mockResolvedValue(undefined);
    }

    function patchWithNewLogo() {
      return PATCH(
        new Request("http://localhost/api/auth/memberships/m2/update", {
          method: "PATCH",
          body: JSON.stringify({
            email: "updated@example.com",
            logoPath: "/uploads/user-logos/u2/logo.webp",
          }),
        }),
        { params: Promise.resolve({ membershipId: "m2" }) },
      );
    }

    it("deletes the previous logo when nobody else uses it", async () => {
      setupOwnerEditingUser();

      const res = await patchWithNewLogo();

      expect(res.status).toBe(200);
      expect(mocks.userCountMock).toHaveBeenCalledWith({
        where: { logoPath: "s3://orders/user-logos/u1/shared.svg" },
      });
      expect(mocks.deleteAttachmentFromS3Mock).toHaveBeenCalledWith(
        "s3://orders/user-logos/u1/shared.svg",
      );
    });

    it("keeps the previous logo when another user still uses it", async () => {
      setupOwnerEditingUser();
      mocks.userCountMock.mockResolvedValue(1);

      const res = await patchWithNewLogo();

      expect(res.status).toBe(200);
      expect(mocks.deleteAttachmentFromS3Mock).not.toHaveBeenCalled();
    });

    it("keeps the previous logo when a pending invite still uses it", async () => {
      setupOwnerEditingUser();
      mocks.inviteCountMock.mockResolvedValue(1);

      const res = await patchWithNewLogo();

      expect(res.status).toBe(200);
      expect(mocks.inviteCountMock).toHaveBeenCalledWith({
        where: { logoPath: "s3://orders/user-logos/u1/shared.svg", status: "PENDING" },
      });
      expect(mocks.deleteAttachmentFromS3Mock).not.toHaveBeenCalled();
    });
  });

  describe("included km override", () => {
    function asOwnerEditingUser() {
      mocks.getAuthenticatedSessionMock.mockResolvedValue({
        sessionId: "session-1",
        userId: "u1",
        email: "owner@example.com",
        userStatus: "ACTIVE",
        activeCompanyId: "c1",
        expiresAt: new Date("2030-01-01T00:00:00.000Z"),
      });
      mocks.getActiveMembershipMock.mockResolvedValue({
        userId: "u1",
        companyId: "c1",
        role: "OWNER",
        status: "ACTIVE",
        permissions: [],
        appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
      });
      mocks.findUniqueMock.mockResolvedValue({
        id: "m2",
        role: "USER",
        status: "ACTIVE",
        companyId: "c1",
        userId: "u2",
      });
    }

    async function patchWith(extra: Record<string, unknown>) {
      const req = new Request("http://localhost/api/auth/memberships/m2/update", {
        method: "PATCH",
        body: JSON.stringify({ email: "updated@example.com", ...extra }),
      });
      return PATCH(req, { params: Promise.resolve({ membershipId: "m2" }) });
    }

    it("saves a whole-number override", async () => {
      asOwnerEditingUser();
      const res = await patchWith({ includedKm: 28 });

      expect(res.status).toBe(200);
      expect(mocks.membershipUpdateMock).toHaveBeenCalledWith({
        where: { id: "m2" },
        data: { warehouseEmail: null, includedKm: 28 },
      });
    });

    it("clears the override (back to the price list) on null or empty", async () => {
      asOwnerEditingUser();
      await patchWith({ includedKm: null });
      expect(mocks.membershipUpdateMock).toHaveBeenLastCalledWith({
        where: { id: "m2" },
        data: { warehouseEmail: null, includedKm: null },
      });

      await patchWith({ includedKm: "" });
      expect(mocks.membershipUpdateMock).toHaveBeenLastCalledWith({
        where: { id: "m2" },
        data: { warehouseEmail: null, includedKm: null },
      });
    });

    it("rejects an invalid value", async () => {
      asOwnerEditingUser();
      const res = await patchWith({ includedKm: "abc" });

      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ ok: false, reason: "INVALID_INCLUDED_KM" });
      expect(mocks.membershipUpdateMock).not.toHaveBeenCalled();
    });
  });

  it("replaces membershipPriceLists when priceListIds are provided", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      sessionId: "session-1",
      userId: "u1",
      email: "owner@example.com",
      userStatus: "ACTIVE",
      activeCompanyId: "c1",
      expiresAt: new Date("2030-01-01T00:00:00.000Z"),
    });

    mocks.getActiveMembershipMock.mockResolvedValue({
      userId: "u1",
      companyId: "c1",
      role: "OWNER",
      status: "ACTIVE",
      permissions: [],
    appAccess: [{ module: "USER_MANAGEMENT", enabled: true, level: "ADMIN" }],
    });

    mocks.findUniqueMock.mockResolvedValue({
      id: "m2",
      role: "USER",
      status: "ACTIVE",
      companyId: "c1",
      userId: "u2",
    });

    const req = new Request("http://localhost/api/auth/memberships/m2/update", {
      method: "PATCH",
      body: JSON.stringify({
        email: "updated@example.com",
        username: "updateduser",
        phoneNumber: "12345678",
        description: "Updated description",
        priceListIds: ["price-list-1", "price-list-2"],
      }),
    });

    const res = await PATCH(req, {
      params: Promise.resolve({ membershipId: "m2" }),
    });

    expect(res.status).toBe(200);

    expect(mocks.membershipPriceListDeleteManyMock).toHaveBeenCalledWith({
      where: { membershipId: "m2" },
    });

    expect(mocks.membershipPriceListCreateManyMock).toHaveBeenCalledWith({
      data: [
        { membershipId: "m2", priceListId: "price-list-1" },
        { membershipId: "m2", priceListId: "price-list-2" },
      ],
    });
  });
});
