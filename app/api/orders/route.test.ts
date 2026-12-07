import { beforeEach, describe, expect, it, vi } from "vitest";

type OrderCounterTransactionCallback = (tx: {
  companyOrderCounter: {
    findUnique: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
}) => unknown;

const mocks = vi.hoisted(() => ({
  getAuthenticatedSessionMock: vi.fn(),
  canCreateOrdersMock: vi.fn(),
  getBookingCatalogMock: vi.fn(),
  buildOrderSummariesMock: vi.fn(),
  buildOrderItemsFromCardsMock: vi.fn(),
  buildOrderEventSnapshotMock: vi.fn(),
  createOrderCreatedEventMock: vi.fn(),
  reserveNextManualOrderNumberMock: vi.fn(),
  sendOrderNotificationEmailMock: vi.fn(),
  sendExtraPickupNotificationEmailMock: vi.fn(),
  createOrderNotificationMock: vi.fn(),
  membershipFindFirstMock: vi.fn(),
  membershipFindManyMock: vi.fn(),
  priceListFindFirstMock: vi.fn(),
  priceListFindManyMock: vi.fn(),
  orderFindManyMock: vi.fn(),
  orderCreateMock: vi.fn(),
  orderNotificationFindFirstMock: vi.fn(),
  orderNotificationFindManyMock: vi.fn(),
  orderItemCreateManyMock: vi.fn(),
  pendingFindManyMock: vi.fn(),
  orderAttachmentCreateMock: vi.fn(),
  pendingDeleteManyMock: vi.fn(),
  transactionMock: vi.fn(),
  queryRawMock: vi.fn(),
  getVisibleCustomPickupAddressMock: vi.fn(),
}));

// The plumber alert reads order lines this mock prisma doesn't have; it has its own tests.
vi.mock("@/lib/orders/alerts/plumberAlert", () => ({ createPlumberAlert: vi.fn(), buildPlumberAlert: vi.fn(), findPlumberWork: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedSession: mocks.getAuthenticatedSessionMock,
}));

vi.mock("@/lib/users/orderAccess", () => ({
  canCreateOrders: mocks.canCreateOrdersMock,
}));

vi.mock("@/lib/booking/catalog/getBookingCatalog", () => ({
  getBookingCatalog: mocks.getBookingCatalogMock,
}));

vi.mock("@/lib/orders/buildOrderSummaries", () => ({
  buildOrderSummaries: mocks.buildOrderSummariesMock,
}));

vi.mock("@/lib/orders/buildOrderItemsFromCards", () => ({
  buildOrderItemsFromCards: mocks.buildOrderItemsFromCardsMock,
}));

vi.mock("@/lib/orders/orderEvents", () => ({
  buildOrderEventSnapshot: mocks.buildOrderEventSnapshotMock,
  createOrderCreatedEvent: mocks.createOrderCreatedEventMock,
}));

vi.mock("@/lib/orders/orderNumber", () => ({
  reserveNextManualOrderNumber: mocks.reserveNextManualOrderNumberMock,
}));

vi.mock("@/lib/orders/orderNotificationEmail", () => ({
  sendOrderNotificationEmail: mocks.sendOrderNotificationEmailMock,
  sendExtraPickupNotificationEmail: mocks.sendExtraPickupNotificationEmailMock,
}));

vi.mock("@/lib/orders/orderNotifications", () => ({
  createOrderNotification: mocks.createOrderNotificationMock,
}));

vi.mock("@/lib/pickupAddresses/visibility", () => ({
  getVisibleCustomPickupAddress: mocks.getVisibleCustomPickupAddressMock,
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    membership: {
      findFirst: mocks.membershipFindFirstMock,
      findMany: mocks.membershipFindManyMock,
    },
    priceList: {
      findFirst: mocks.priceListFindFirstMock,
      findMany: mocks.priceListFindManyMock,
    },
    order: {
      findMany: mocks.orderFindManyMock,
      create: mocks.orderCreateMock,
    },
    orderNotification: {
      findFirst: mocks.orderNotificationFindFirstMock,
      findMany: mocks.orderNotificationFindManyMock,
    },
    orderItem: {
      createMany: mocks.orderItemCreateManyMock,
    },
    pendingOrderAttachment: {
      findMany: mocks.pendingFindManyMock,
      deleteMany: mocks.pendingDeleteManyMock,
    },
    orderAttachment: {
      create: mocks.orderAttachmentCreateMock,
    },
    $transaction: mocks.transactionMock,
    $queryRaw: mocks.queryRawMock,
  },
}));

import { GET, POST } from "./route";

describe("routes in /api/orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canCreateOrdersMock.mockReturnValue(true);
    mocks.buildOrderSummariesMock.mockReturnValue({
      productsSummary: "Product summary",
      deliveryTypeSummary: "Delivery summary",
      servicesSummary: "Service summary",
    });
    mocks.buildOrderEventSnapshotMock.mockReturnValue({
      status: "processing",
      statusNotes: "",
    });
    mocks.createOrderCreatedEventMock.mockResolvedValue(undefined);
    mocks.reserveNextManualOrderNumberMock.mockResolvedValue(20000);
    mocks.createOrderNotificationMock.mockResolvedValue({
      id: "notification-1",
      createdAt: new Date("2030-01-01T00:00:00.000Z"),
    });
    mocks.buildOrderItemsFromCardsMock.mockReturnValue([]);
    mocks.getBookingCatalogMock.mockResolvedValue({
      products: [],
      specialOptions: [],
    });
    mocks.membershipFindManyMock.mockResolvedValue([]);
    mocks.priceListFindFirstMock.mockResolvedValue({
      id: "selected-price-list",
    });
    mocks.priceListFindManyMock.mockResolvedValue([]);
    mocks.orderNotificationFindFirstMock.mockResolvedValue(null);
    mocks.orderNotificationFindManyMock.mockResolvedValue([]);
    mocks.pendingFindManyMock.mockResolvedValue([]);
    mocks.pendingDeleteManyMock.mockResolvedValue({ count: 0 });
    mocks.queryRawMock.mockResolvedValue([]);
    mocks.orderCreateMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20000,
      orderNumber: "PO-1",
      createdAt: new Date("2030-01-01T00:00:00.000Z"),
    });
    mocks.transactionMock.mockImplementation(
      async (callback: OrderCounterTransactionCallback) =>
        callback({
          companyOrderCounter: {
            findUnique: vi.fn().mockResolvedValue(null),
            create: vi
              .fn()
              .mockResolvedValue({ companyId: "company-1", nextNumber: 20001 }),
            update: vi.fn(),
          },
        }),
    );
  });

  it("GET returns 401 when the user is not authenticated", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue(null);

    const res = await GET(new Request("http://localhost/api/orders"));

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "UNAUTHORIZED",
    });
  });

  it("GET scopes order creators to their customer or creator membership and returns mapped rows", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindManyMock.mockResolvedValue([
      {
        id: "order-1",
        displayId: 20001,
        status: "fail",
        statusNotes: null,
        deliveryDate: "2030-01-15",
        timeWindow: "08-12",
        customerLabel: "Acme",
        customerName: "Alice",
        orderNumber: "PO-1",
        phone: "12345678",
        pickupAddress: "Pickup 1",
        extraPickupAddress: ["Pickup 2"],
        deliveryAddress: "Delivery 1",
        returnAddress: null,
        productsSummary: "Van",
        deliveryTypeSummary: "Standard",
        servicesSummary: "Carry",
        description: null,
        cashierName: null,
        cashierPhone: null,
        customerComments: null,
        driverInfo: null,
        subcontractorMembershipId: null,
        subcontractor: null,
        driver: null,
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
        updatedAt: new Date("2030-01-02T00:00:00.000Z"),
        lastInboundEmailAt: new Date("2030-01-03T00:00:00.000Z"),
        lastOutboundEmailAt: new Date("2030-01-02T00:00:00.000Z"),
        lastNotificationAt: null,
        needsEmailAttention: true,
        unreadInboundEmailCount: 1,
        needsNotificationAttention: false,
        unreadNotificationCount: 0,
        priceExVat: 1000,
        priceSubcontractor: 700,
        rabatt: null,
        leggTil: null,
        subcontractorMinus: null,
        subcontractorPlus: null,
        createdByMembershipId: "membership-1",
        lastEditedByMembershipId: null,
        customerMembershipId: "membership-1",
        legacyWordpressAuthorId: null,
        customerMembership: {
          user: {
            username: "assigned-store",
            email: "store@example.com",
          },
        },
        createdByMembership: {
          user: {
            username: "creator",
            email: "creator@example.com",
          },
        },
        lastEditedByMembership: null,
      },
    ]);

    const res = await GET(
      new Request(
        "http://localhost/api/orders?search=A%20C%20M%20E&status=failed&page=1&rowsPerPage=10",
      ),
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      orders: [
        expect.objectContaining({
          id: "order-1",
          customer: "Acme",
          status: "failed",
          createdBy: "assigned-store",
          lastEditedBy: "",
          needsEmailAttention: false,
          unreadInboundEmailCount: 0,
        }),
      ],
      page: 1,
      rowsPerPage: 10,
    });
    expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          companyId: "company-1",
          status: {
            in: ["failed", "fail"],
          },
          OR: [
            { customerMembershipId: "membership-1" },
            { createdByMembershipId: "membership-1" },
          ],
        }),
      }),
    );
  });

  it("GET includes orders whose only search match is an extra pickup address", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.queryRawMock.mockResolvedValue([{ id: "order-9" }]);
    mocks.orderFindManyMock.mockResolvedValue([
      {
        id: "order-9",
        displayId: 20009,
        status: "processing",
        statusNotes: null,
        deliveryDate: "2030-01-15",
        timeWindow: "08-12",
        customerLabel: "Acme",
        customerName: "Alice",
        orderNumber: "PO-9",
        phone: "12345678",
        pickupAddress: "Pickup 1",
        extraPickupAddress: ["Warehouse Lane 12"],
        deliveryAddress: "Delivery 1",
        returnAddress: null,
        productsSummary: "Van",
        deliveryTypeSummary: "Standard",
        servicesSummary: "Carry",
        description: null,
        cashierName: null,
        cashierPhone: null,
        customerComments: null,
        driverInfo: null,
        subcontractorMembershipId: null,
        subcontractor: null,
        driver: null,
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
        updatedAt: new Date("2030-01-02T00:00:00.000Z"),
        lastInboundEmailAt: null,
        lastOutboundEmailAt: null,
        lastNotificationAt: null,
        needsEmailAttention: false,
        unreadInboundEmailCount: 0,
        needsNotificationAttention: false,
        unreadNotificationCount: 0,
        priceExVat: 1000,
        priceSubcontractor: 700,
        rabatt: null,
        leggTil: null,
        subcontractorMinus: null,
        subcontractorPlus: null,
        createdByMembershipId: "membership-1",
        lastEditedByMembershipId: null,
        customerMembershipId: "membership-1",
        legacyWordpressAuthorId: null,
        customerMembership: {
          user: {
            username: "assigned-store",
            email: "store@example.com",
          },
        },
        createdByMembership: {
          user: {
            username: "creator",
            email: "creator@example.com",
          },
        },
        lastEditedByMembership: null,
      },
    ]);

    const res = await GET(
      new Request(
        "http://localhost/api/orders?search=Warehouse%20Lane&page=1&rowsPerPage=10",
      ),
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      orders: [
        expect.objectContaining({
          id: "order-9",
          customer: "Acme",
        }),
      ],
      page: 1,
      rowsPerPage: 10,
    });
    expect(mocks.queryRawMock).toHaveBeenCalled();
    expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([
            expect.objectContaining({
              OR: expect.arrayContaining([
                { id: { in: ["order-9"] } },
              ]),
            }),
          ]),
        }),
      }),
    );
  });

  it("GET sorts archive rows by alerts, future delivery date, time window, and display id", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "admin-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "admin-membership",
      role: "ADMIN",
      permissions: [],
    });

    const baseOrder = {
      id: "base-order",
      displayId: 20000,
      status: "processing",
      statusNotes: null,
      deliveryDate: "2099-01-01",
      timeWindow: "10:00-16:00",
      customerLabel: "Acme",
      customerName: "Alice",
      orderNumber: "PO-1",
      phone: "12345678",
      phoneTwo: null,
      email: null,
      pickupAddress: "Pickup 1",
      extraPickupAddress: [],
      extraPickupContacts: null,
      deliveryAddress: "Delivery 1",
      returnAddress: null,
      items: [],
      productsSummary: "Van",
      deliveryTypeSummary: "Standard",
      servicesSummary: "Carry",
      description: null,
      cashierName: null,
      cashierPhone: null,
      customerComments: null,
      driverInfo: null,
      subcontractorMembershipId: null,
      subcontractor: null,
      driver: null,
      createdAt: new Date("2030-01-01T00:00:00.000Z"),
      updatedAt: new Date("2030-01-02T00:00:00.000Z"),
      lastInboundEmailAt: null,
      lastOutboundEmailAt: null,
      lastNotificationAt: null,
      needsEmailAttention: false,
      unreadInboundEmailCount: 0,
      needsNotificationAttention: false,
      unreadNotificationCount: 0,
      priceExVat: 1000,
      priceSubcontractor: 700,
      createdByMembershipId: "admin-membership",
      lastEditedByMembershipId: null,
      customerMembershipId: "admin-membership",
      legacyWordpressAuthorId: null,
      customerMembership: {
        user: {
          username: "assigned-store",
          email: "store@example.com",
        },
      },
      createdByMembership: {
        user: {
          username: "creator",
          email: "creator@example.com",
        },
      },
      lastEditedByMembership: null,
      events: [],
    };

    mocks.orderFindManyMock.mockResolvedValue([
      {
        ...baseOrder,
        id: "future-later-date",
        displayId: 20005,
        deliveryDate: "2099-01-02",
        timeWindow: "10:00-16:00",
      },
      {
        ...baseOrder,
        id: "past-alert",
        displayId: 20001,
        deliveryDate: "2000-01-01",
        needsNotificationAttention: true,
      },
      {
        ...baseOrder,
        id: "future-same-date-later-window",
        displayId: 20003,
        deliveryDate: "2099-01-01",
        timeWindow: "16:00-21:00",
      },
      {
        ...baseOrder,
        id: "past-no-alert",
        displayId: 20006,
        deliveryDate: "2000-01-02",
      },
      {
        ...baseOrder,
        id: "future-same-date-earlier-window",
        displayId: 20002,
        deliveryDate: "2099-01-01",
        timeWindow: "10:00-16:00",
      },
    ]);

    const res = await GET(
      new Request("http://localhost/api/orders?page=1&rowsPerPage=10"),
    );

    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.orders.map((order: { id: string }) => order.id)).toEqual([
      "past-alert",
      "future-later-date",
      "future-same-date-earlier-window",
      "future-same-date-later-window",
      "past-no-alert",
    ]);
    expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { needsNotificationAttention: "desc" },
          { needsEmailAttention: "desc" },
          { deliveryDate: { sort: "asc", nulls: "last" } },
          { timeWindow: { sort: "asc", nulls: "last" } },
          { displayId: "desc" },
        ],
      }),
    );
  });

  it("GET returns the assigned store label for the archive store column", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      companyId: "company-1",
      role: "USER",
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindManyMock.mockResolvedValue([
      {
        id: "order-1",
        displayId: 20001,
        status: "processing",
        statusNotes: null,
        deliveryDate: "2030-01-15",
        timeWindow: "08-12",
        customerLabel: "Acme",
        customerName: "Alice",
        orderNumber: "PO-1",
        phone: "12345678",
        email: null,
        pickupAddress: "Pickup 1",
        extraPickupAddress: [],
        extraPickupContacts: null,
        deliveryAddress: "Delivery 1",
        returnAddress: null,
        items: [],
        productsSummary: "Van",
        deliveryTypeSummary: "Standard",
        servicesSummary: "Carry",
        description: null,
        cashierName: null,
        cashierPhone: null,
        customerComments: null,
        driverInfo: null,
        subcontractorMembershipId: null,
        subcontractor: null,
        driver: null,
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
        updatedAt: new Date("2030-01-02T00:00:00.000Z"),
        lastInboundEmailAt: null,
        lastOutboundEmailAt: null,
        lastNotificationAt: null,
        needsEmailAttention: false,
        unreadInboundEmailCount: 0,
        needsNotificationAttention: false,
        unreadNotificationCount: 0,
        priceExVat: 1000,
        priceSubcontractor: 700,
        createdByMembershipId: "membership-1",
        lastEditedByMembershipId: null,
        customerMembershipId: "membership-1",
        legacyWordpressAuthorId: 15,
        customerMembership: {
          user: {
            username: "assigned-wp-store",
            email: "wp-store@example.com",
          },
        },
        createdByMembership: {
          user: {
            username: "wrong-creator",
            email: "wrong@example.com",
          },
        },
        lastEditedByMembership: null,
      },
    ]);
    mocks.membershipFindManyMock.mockResolvedValue([
      {
        legacyWordpressUserId: 15,
        user: {
          username: "legacy-creator",
          email: "legacy@example.com",
        },
      },
    ]);

    const res = await GET(new Request("http://localhost/api/orders"));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      orders: [
        expect.objectContaining({
          id: "order-1",
          createdBy: "assigned-wp-store",
        }),
      ],
      page: 1,
      rowsPerPage: 25,
    });
    expect(mocks.membershipFindManyMock).toHaveBeenCalledWith({
      where: {
        companyId: "company-1",
        legacyWordpressUserId: {
          in: [15],
        },
        status: "ACTIVE",
      },
      select: {
        legacyWordpressUserId: true,
        user: {
          select: {
            username: true,
            email: true,
          },
        },
      },
    });
  });

  describe("latest action event for the 'last edited by' label", () => {
    // Prisma can't push `events: { take: 1 }` down to SQL for a batch of
    // orders: it loaded every event of every page order and trimmed in
    // memory (13 s on a ~1,700-row page in prod). The route now asks
    // Postgres for exactly one newest event per order instead.
    function pageOrder(overrides: Record<string, unknown> = {}) {
      return {
        id: "order-1",
        displayId: 20001,
        status: "processing",
        statusNotes: null,
        deliveryDate: "2030-01-15",
        timeWindow: "08-12",
        customerLabel: "Acme",
        customerName: "Alice",
        orderNumber: "PO-1",
        phone: "12345678",
        email: null,
        pickupAddress: "Pickup 1",
        extraPickupAddress: [],
        extraPickupContacts: null,
        deliveryAddress: "Delivery 1",
        returnAddress: null,
        items: [],
        productsSummary: "Van",
        deliveryTypeSummary: "Standard",
        servicesSummary: "Carry",
        description: null,
        cashierName: null,
        cashierPhone: null,
        customerComments: null,
        driverInfo: null,
        subcontractorMembershipId: null,
        subcontractor: null,
        driver: null,
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
        updatedAt: new Date("2030-01-02T00:00:00.000Z"),
        lastInboundEmailAt: null,
        lastOutboundEmailAt: null,
        lastNotificationAt: null,
        needsEmailAttention: false,
        unreadInboundEmailCount: 0,
        needsNotificationAttention: false,
        unreadNotificationCount: 0,
        priceExVat: 1000,
        priceSubcontractor: 700,
        createdByMembershipId: "membership-1",
        lastEditedByMembershipId: null,
        customerMembershipId: "membership-1",
        legacyWordpressAuthorId: null,
        customerMembership: null,
        createdByMembership: { user: { username: "store", email: "store@example.com" } },
        lastEditedByMembership: { user: { username: "editor", email: "editor@example.com" } },
        ...overrides,
      };
    }

    type RawSqlArg = { sql: string; values: unknown[] };

    function latestEventQueryCalls() {
      return mocks.queryRawMock.mock.calls
        .map((call) => call[0] as RawSqlArg)
        .filter((query) => query.sql.includes('"OrderEvent"'));
    }

    beforeEach(() => {
      mocks.getAuthenticatedSessionMock.mockResolvedValue({ userId: "user-1", activeCompanyId: "company-1" });
      mocks.membershipFindFirstMock.mockResolvedValue({
        id: "membership-1",
        companyId: "company-1",
        role: "ADMIN",
        permissions: [],
      });
    });

    it("GET no longer asks Prisma to include events on the page query", async () => {
      mocks.orderFindManyMock.mockResolvedValue([pageOrder()]);

      await GET(new Request("http://localhost/api/orders"));

      const pageQuery = mocks.orderFindManyMock.mock.calls.find(
        (call) => (call[0] as { where?: { id?: unknown } }).where?.id,
      );
      expect(pageQuery).toBeDefined();
      expect((pageQuery![0] as { select: Record<string, unknown> }).select).not.toHaveProperty("events");
    });

    it("GET loads one newest event per page order in a single DISTINCT ON query", async () => {
      mocks.orderFindManyMock.mockResolvedValue([
        pageOrder(),
        pageOrder({ id: "order-2", displayId: 20002 }),
      ]);

      await GET(new Request("http://localhost/api/orders"));

      const calls = latestEventQueryCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].sql).toMatch(/DISTINCT ON \("orderId"\)/);
      expect(calls[0].sql).toMatch(/ORDER BY "orderId", "createdAt" DESC/);
      // All page ids go in as one array parameter, not one $n per order.
      expect(calls[0].values).toContainEqual(expect.arrayContaining(["order-1", "order-2"]));
      expect(calls[0].values).toHaveLength(1);
    });

    it("GET uses the newest action event's title as 'last edited by'", async () => {
      mocks.orderFindManyMock.mockResolvedValue([
        pageOrder(),
        pageOrder({ id: "order-2", displayId: 20002 }),
      ]);
      mocks.queryRawMock.mockImplementation(async (query: RawSqlArg) =>
        query.sql.includes('"OrderEvent"')
          ? [{ orderId: "order-1", payload: { kind: "action", title: "Status set by Kari" } }]
          : [],
      );

      const json = await (await GET(new Request("http://localhost/api/orders"))).json();
      const byId = new Map(
        (json.orders as Array<{ id: string; lastEditedBy: string }>).map((order) => [order.id, order.lastEditedBy]),
      );

      expect(byId.get("order-1")).toBe("Status set by Kari");
      // No event row → falls back to the last-edited-by membership, as before.
      expect(byId.get("order-2")).toBe("editor");
    });

    it("GET falls back to the membership label when the newest event is not an action", async () => {
      mocks.orderFindManyMock.mockResolvedValue([pageOrder()]);
      mocks.queryRawMock.mockImplementation(async (query: RawSqlArg) =>
        query.sql.includes('"OrderEvent"')
          ? [{ orderId: "order-1", payload: { kind: "email", title: "ignored" } }]
          : [],
      );

      const json = await (await GET(new Request("http://localhost/api/orders"))).json();

      expect(json.orders[0].lastEditedBy).toBe("editor");
    });

    it("GET narrows to one order with ?orderId= (dashboard Conversations deep link), keeping company scoping", async () => {
      mocks.orderFindManyMock.mockResolvedValue([pageOrder()]);

      await GET(new Request("http://localhost/api/orders?orderId=order-1"));

      const candidateWhere = (mocks.orderFindManyMock.mock.calls[0][0] as { where: Record<string, unknown> }).where;
      expect(candidateWhere.id).toBe("order-1");
      expect(candidateWhere.companyId).toBe("company-1");
    });

    it("GET skips the event query when the page is empty", async () => {
      mocks.orderFindManyMock.mockResolvedValue([]);

      await GET(new Request("http://localhost/api/orders"));

      expect(latestEventQueryCalls()).toHaveLength(0);
    });
  });

  describe("GSM / prepare email / SMS markers for the alerts column", () => {
    function archiveOrder(overrides: Record<string, unknown> = {}) {
      return {
        id: "order-1",
        displayId: 20001,
        status: "processing",
        statusNotes: null,
        deliveryDate: "2030-01-15",
        timeWindow: "08-12",
        customerLabel: "Acme",
        customerName: "Alice",
        orderNumber: "PO-1",
        phone: "12345678",
        email: null,
        pickupAddress: "Pickup 1",
        extraPickupAddress: [],
        extraPickupContacts: null,
        deliveryAddress: "Delivery 1",
        returnAddress: null,
        items: [],
        productsSummary: "Van",
        deliveryTypeSummary: "Standard",
        servicesSummary: "Carry",
        description: null,
        cashierName: null,
        cashierPhone: null,
        customerComments: null,
        driverInfo: null,
        subcontractorMembershipId: null,
        subcontractor: null,
        driver: null,
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
        updatedAt: new Date("2030-01-02T00:00:00.000Z"),
        lastInboundEmailAt: null,
        lastOutboundEmailAt: null,
        lastNotificationAt: null,
        needsEmailAttention: false,
        unreadInboundEmailCount: 0,
        needsNotificationAttention: false,
        unreadNotificationCount: 0,
        priceExVat: 1000,
        priceSubcontractor: 700,
        createdByMembershipId: "membership-1",
        lastEditedByMembershipId: null,
        customerMembershipId: "membership-1",
        legacyWordpressAuthorId: null,
        customerMembership: null,
        createdByMembership: { user: { username: "store", email: "store@example.com" } },
        lastEditedByMembership: null,
        gsmSentAt: new Date("2030-01-03T00:00:00.000Z"),
        prepareEmailSentAt: new Date("2030-01-03T12:00:00.000Z"),
        _count: { smsMessages: 2 },
        smsMessages: [
          {
            status: "DELIVERED",
            createdAt: new Date("2030-01-04T09:00:00.000Z"),
            sentAt: new Date("2030-01-04T09:00:01.000Z"),
            statusUpdatedAt: new Date("2030-01-04T09:00:05.000Z"),
          },
        ],
        ...overrides,
      };
    }

    beforeEach(() => {
      mocks.getAuthenticatedSessionMock.mockResolvedValue({ userId: "user-1", activeCompanyId: "company-1" });
      mocks.membershipFindManyMock.mockResolvedValue([]);
    });

    it("GET only sends the detailed marker fields (no separate yes/no flags)", async () => {
      mocks.membershipFindFirstMock.mockResolvedValue({
        id: "membership-1",
        companyId: "company-1",
        role: "ADMIN",
        permissions: [],
      });
      mocks.orderFindManyMock.mockResolvedValue([archiveOrder()]);

      const json = await (await GET(new Request("http://localhost/api/orders"))).json();

      expect(json.orders[0]).not.toHaveProperty("sentToGsm");
      expect(json.orders[0]).not.toHaveProperty("smsSent");
      // Failed SMS don't count towards smsCount.
      expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            gsmSentAt: true,
            prepareEmailSentAt: true,
            _count: { select: { smsMessages: { where: { status: { not: "FAILED" } } } } },
          }),
        }),
      );
    });

    it("GET gives admins the GSM send time and the latest SMS status, time and sent count", async () => {
      mocks.membershipFindFirstMock.mockResolvedValue({
        id: "membership-1",
        companyId: "company-1",
        role: "ADMIN",
        permissions: [],
      });
      mocks.orderFindManyMock.mockResolvedValue([
        archiveOrder(),
        archiveOrder({
          id: "order-2",
          displayId: 20002,
          gsmSentAt: null,
          prepareEmailSentAt: null,
          _count: { smsMessages: 0 },
          smsMessages: [
            { status: "FAILED", createdAt: new Date("2030-01-05T10:00:00.000Z"), sentAt: null, statusUpdatedAt: null },
          ],
        }),
        archiveOrder({ id: "order-3", displayId: 20003, _count: { smsMessages: 0 }, smsMessages: [] }),
      ]);

      const json = await (await GET(new Request("http://localhost/api/orders"))).json();

      expect(json.orders).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: "order-1",
            gsmSentAt: "2030-01-03T00:00:00.000Z",
            prepareEmailSentAt: "2030-01-03T12:00:00.000Z",
            smsStatus: "DELIVERED",
            // Status time wins over send time.
            smsAt: "2030-01-04T09:00:05.000Z",
            smsCount: 2,
          }),
          // Falls back to createdAt when the SMS never got sent.
          expect.objectContaining({ id: "order-2", gsmSentAt: null, prepareEmailSentAt: null, smsStatus: "FAILED", smsAt: "2030-01-05T10:00:00.000Z", smsCount: 0 }),
          expect.objectContaining({ id: "order-3", smsStatus: null, smsAt: null, smsCount: 0 }),
        ]),
      );
      expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            smsMessages: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { status: true, createdAt: true, sentAt: true, statusUpdatedAt: true },
            },
          }),
        }),
      );
    });

    it("GET never exposes the markers to order creators", async () => {
      mocks.membershipFindFirstMock.mockResolvedValue({
        id: "membership-1",
        companyId: "company-1",
        role: "USER",
        permissions: [{ permission: "BOOKING_CREATE" }],
      });
      mocks.orderFindManyMock.mockResolvedValue([archiveOrder()]);

      const json = await (await GET(new Request("http://localhost/api/orders"))).json();

      expect(json.orders).toEqual([
        expect.objectContaining({
          id: "order-1",
          gsmSentAt: null,
          prepareEmailSentAt: null,
          smsStatus: null,
          smsAt: null,
          smsCount: 0,
        }),
      ]);
    });
  });

  it("GET filters the admin store dropdown by assigned customer membership", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "admin-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "admin-membership",
      role: "ADMIN",
      permissions: [],
    });
    mocks.orderFindManyMock.mockResolvedValue([]);

    const res = await GET(
      new Request(
        "http://localhost/api/orders?createdById=store-membership&page=1&rowsPerPage=10",
      ),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          companyId: "company-1",
          OR: [
            { customerMembershipId: "store-membership" },
            {
              customerMembershipId: null,
              createdByMembershipId: "store-membership",
            },
          ],
        }),
      }),
    );
  });

  it("GET filters and normalizes equivalent driver names", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "admin-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "admin-membership",
      role: "ADMIN",
      permissions: [],
    });

    const candidateBase = {
      displayId: 20001,
      deliveryDate: "2030-01-15",
      timeWindow: "08-12",
      extraPickupAddress: [],
      needsEmailAttention: false,
      unreadInboundEmailCount: 0,
      needsNotificationAttention: false,
      unreadNotificationCount: 0,
      createdByMembership: {
        user: { username: "creator", email: "creator@example.com" },
      },
      customerMembership: null,
    };
    const candidates = [
      { ...candidateBase, id: "order-1", driver: "Ronalds" },
      { ...candidateBase, id: "order-2", displayId: 20002, driver: "ronallds" },
      { ...candidateBase, id: "order-3", displayId: 20003, driver: "Alice" },
    ];
    const fullOrders = candidates.slice(0, 2).map((candidate) => ({
      ...candidate,
      status: "processing",
      items: [],
      customerLabel: "Acme",
      customerName: "Customer",
      createdAt: new Date("2030-01-01T00:00:00.000Z"),
      updatedAt: new Date("2030-01-02T00:00:00.000Z"),
      createdByMembershipId: "admin-membership",
      customerMembershipId: null,
      lastEditedByMembershipId: null,
      lastEditedByMembership: null,
      legacyWordpressAuthorId: null,
      events: [],
    }));
    mocks.orderFindManyMock
      .mockResolvedValueOnce(candidates)
      .mockResolvedValueOnce(fullOrders);

    const res = await GET(
      new Request("http://localhost/api/orders?driver=Ronalds&page=1&rowsPerPage=10"),
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.orders).toHaveLength(2);
    expect(data.orders.map((order: { driver: string }) => order.driver)).toEqual([
      "Ronalds",
      "Ronalds",
    ]);
  });

  it("GET with several driver params keeps only orders that have every picked driver", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "admin-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "admin-membership",
      role: "ADMIN",
      permissions: [],
    });

    const candidateBase = {
      displayId: 20001,
      deliveryDate: "2030-01-15",
      timeWindow: "08-12",
      extraPickupAddress: [],
      needsEmailAttention: false,
      unreadInboundEmailCount: 0,
      needsNotificationAttention: false,
      unreadNotificationCount: 0,
      createdByMembership: {
        user: { username: "creator", email: "creator@example.com" },
      },
      customerMembership: null,
    };
    const candidates = [
      { ...candidateBase, id: "order-1", driver: "Ronalds" },
      { ...candidateBase, id: "order-2", displayId: 20002, driver: "Ronalds, Gints" },
      { ...candidateBase, id: "order-3", displayId: 20003, driver: "Gints" },
    ];
    const fullOrders = [candidates[1]].map((candidate) => ({
      ...candidate,
      status: "processing",
      items: [],
      customerLabel: "Acme",
      customerName: "Customer",
      createdAt: new Date("2030-01-01T00:00:00.000Z"),
      updatedAt: new Date("2030-01-02T00:00:00.000Z"),
      createdByMembershipId: "admin-membership",
      customerMembershipId: null,
      lastEditedByMembershipId: null,
      lastEditedByMembership: null,
      legacyWordpressAuthorId: null,
      events: [],
    }));
    mocks.orderFindManyMock
      .mockResolvedValueOnce(candidates)
      .mockResolvedValueOnce(fullOrders);

    const res = await GET(
      new Request("http://localhost/api/orders?driver=ronalds&driver=gints&page=1&rowsPerPage=10"),
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.orders).toHaveLength(1);
    expect(mocks.orderFindManyMock.mock.calls[1][0].where.id.in).toEqual(["order-2"]);
  });

  it("GET ignores the driver filter for non-admin members", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "user-membership",
      role: "USER",
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const candidateBase = {
      displayId: 20001,
      deliveryDate: "2030-01-15",
      timeWindow: "08-12",
      extraPickupAddress: [],
      needsEmailAttention: false,
      unreadInboundEmailCount: 0,
      needsNotificationAttention: false,
      unreadNotificationCount: 0,
      createdByMembership: {
        user: { username: "creator", email: "creator@example.com" },
      },
      customerMembership: null,
    };
    const candidates = [
      { ...candidateBase, id: "order-1", driver: "Ronalds" },
      { ...candidateBase, id: "order-2", displayId: 20002, driver: "Alice" },
    ];
    const fullOrders = candidates.map((candidate) => ({
      ...candidate,
      status: "processing",
      items: [],
      customerLabel: "Acme",
      customerName: "Customer",
      createdAt: new Date("2030-01-01T00:00:00.000Z"),
      updatedAt: new Date("2030-01-02T00:00:00.000Z"),
      createdByMembershipId: "user-membership",
      customerMembershipId: "user-membership",
      lastEditedByMembershipId: null,
      lastEditedByMembership: null,
      legacyWordpressAuthorId: null,
      events: [],
    }));
    mocks.orderFindManyMock
      .mockResolvedValueOnce(candidates)
      .mockResolvedValueOnce(fullOrders);

    const res = await GET(
      new Request("http://localhost/api/orders?driver=Ronalds&page=1&rowsPerPage=10"),
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.orders).toHaveLength(2);
  });

  it("GET resolves the pricelist name for orders that reference one", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      companyId: "company-1",
      role: "USER",
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindManyMock.mockResolvedValue([
      {
        id: "order-1",
        displayId: 20001,
        status: "processing",
        statusNotes: null,
        deliveryDate: "2030-01-15",
        timeWindow: "08-12",
        customerLabel: "Acme",
        customerName: "Alice",
        orderNumber: "PO-1",
        phone: "12345678",
        email: null,
        pickupAddress: "Pickup 1",
        extraPickupAddress: [],
        extraPickupContacts: null,
        deliveryAddress: "Delivery 1",
        returnAddress: null,
        items: [],
        productsSummary: "Van",
        deliveryTypeSummary: "Standard",
        servicesSummary: "Carry",
        description: null,
        cashierName: null,
        cashierPhone: null,
        customerComments: null,
        driverInfo: null,
        subcontractorMembershipId: null,
        subcontractor: null,
        driver: null,
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
        updatedAt: new Date("2030-01-02T00:00:00.000Z"),
        lastInboundEmailAt: null,
        lastOutboundEmailAt: null,
        lastNotificationAt: null,
        needsEmailAttention: false,
        unreadInboundEmailCount: 0,
        needsNotificationAttention: false,
        unreadNotificationCount: 0,
        priceExVat: 1000,
        priceSubcontractor: 700,
        priceListId: "price-list-1",
        createdByMembershipId: "membership-1",
        lastEditedByMembershipId: null,
        customerMembershipId: "membership-1",
        legacyWordpressAuthorId: null,
        customerMembership: {
          user: { username: "assigned-store", email: "store@example.com" },
        },
        createdByMembership: {
          user: { username: "creator", email: "creator@example.com" },
        },
        lastEditedByMembership: null,
      },
    ]);
    mocks.priceListFindManyMock.mockResolvedValue([
      { id: "price-list-1", name: "Standard" },
    ]);

    const res = await GET(new Request("http://localhost/api/orders"));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      orders: [
        expect.objectContaining({
          id: "order-1",
          priceListId: "price-list-1",
          priceListName: "Standard",
        }),
      ],
      page: 1,
      rowsPerPage: 25,
    });
    expect(mocks.priceListFindManyMock).toHaveBeenCalledWith({
      where: { id: { in: ["price-list-1"] } },
      select: { id: true, name: true },
    });
  });

  it("GET maps orders without a pricelist to empty id/name instead of crashing", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      companyId: "company-1",
      role: "USER",
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindManyMock.mockResolvedValue([
      {
        id: "order-1",
        displayId: 20001,
        status: "processing",
        statusNotes: null,
        deliveryDate: "2030-01-15",
        timeWindow: "08-12",
        customerLabel: "Acme",
        customerName: "Alice",
        orderNumber: "PO-1",
        phone: "12345678",
        email: null,
        pickupAddress: "Pickup 1",
        extraPickupAddress: [],
        extraPickupContacts: null,
        deliveryAddress: "Delivery 1",
        returnAddress: null,
        items: [],
        productsSummary: "Van",
        deliveryTypeSummary: "Standard",
        servicesSummary: "Carry",
        description: null,
        cashierName: null,
        cashierPhone: null,
        customerComments: null,
        driverInfo: null,
        subcontractorMembershipId: null,
        subcontractor: null,
        driver: null,
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
        updatedAt: new Date("2030-01-02T00:00:00.000Z"),
        lastInboundEmailAt: null,
        lastOutboundEmailAt: null,
        lastNotificationAt: null,
        needsEmailAttention: false,
        unreadInboundEmailCount: 0,
        needsNotificationAttention: false,
        unreadNotificationCount: 0,
        priceExVat: 1000,
        priceSubcontractor: 700,
        priceListId: null,
        createdByMembershipId: "membership-1",
        lastEditedByMembershipId: null,
        customerMembershipId: "membership-1",
        legacyWordpressAuthorId: null,
        customerMembership: {
          user: { username: "assigned-store", email: "store@example.com" },
        },
        createdByMembership: {
          user: { username: "creator", email: "creator@example.com" },
        },
        lastEditedByMembership: null,
      },
    ]);

    const res = await GET(new Request("http://localhost/api/orders"));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      orders: [
        expect.objectContaining({
          id: "order-1",
          priceListId: "",
          priceListName: "",
        }),
      ],
      page: 1,
      rowsPerPage: 25,
    });
    expect(mocks.priceListFindManyMock).not.toHaveBeenCalled();
  });

  it("GET marks which rows are website orders, so the table can tint them", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      companyId: "company-1",
      role: "USER",
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindManyMock.mockResolvedValue([
      {
        id: "order-1",
        displayId: 20001,
        status: "processing",
        statusNotes: null,
        deliveryDate: "2030-01-15",
        timeWindow: "08-12",
        customerLabel: "Acme",
        customerName: "Alice",
        orderNumber: "PO-1",
        phone: "12345678",
        email: null,
        pickupAddress: "Pickup 1",
        extraPickupAddress: [],
        extraPickupContacts: null,
        deliveryAddress: "Delivery 1",
        returnAddress: null,
        items: [],
        productsSummary: "Van",
        deliveryTypeSummary: "Standard",
        servicesSummary: "Carry",
        description: null,
        cashierName: null,
        cashierPhone: null,
        customerComments: null,
        driverInfo: null,
        subcontractorMembershipId: null,
        subcontractor: null,
        driver: null,
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
        updatedAt: new Date("2030-01-02T00:00:00.000Z"),
        lastInboundEmailAt: null,
        lastOutboundEmailAt: null,
        lastNotificationAt: null,
        needsEmailAttention: false,
        unreadInboundEmailCount: 0,
        needsNotificationAttention: false,
        unreadNotificationCount: 0,
        priceExVat: 1000,
        priceSubcontractor: 700,
        priceListId: null,
        createdByMembershipId: "membership-1",
        lastEditedByMembershipId: null,
        customerMembershipId: "membership-1",
        legacyWordpressAuthorId: null,
        isWebsiteOrder: true,
        customerMembership: {
          user: { username: "assigned-store", email: "store@example.com" },
        },
        createdByMembership: {
          user: { username: "creator", email: "creator@example.com" },
        },
        lastEditedByMembership: null,
      },
    ]);

    const res = await GET(new Request("http://localhost/api/orders"));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      ok: true,
      orders: [
        expect.objectContaining({ id: "order-1", isWebsiteOrder: true }),
      ],
      page: 1,
      rowsPerPage: 25,
    });
  });

  it("GET filters orders by the selected pricelist id", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "admin-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "admin-membership",
      role: "ADMIN",
      permissions: [],
    });
    mocks.orderFindManyMock.mockResolvedValue([]);

    const res = await GET(
      new Request(
        "http://localhost/api/orders?pricelistId=price-list-1&page=1&rowsPerPage=10",
      ),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          companyId: "company-1",
          priceListId: "price-list-1",
        }),
      }),
    );
  });

  it("GET filters orders with no pricelist assigned via the none sentinel", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "admin-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "admin-membership",
      role: "ADMIN",
      permissions: [],
    });
    mocks.orderFindManyMock.mockResolvedValue([]);

    const res = await GET(
      new Request(
        "http://localhost/api/orders?pricelistId=__none__&page=1&rowsPerPage=10",
      ),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          companyId: "company-1",
          priceListId: null,
        }),
      }),
    );
  });

  it("GET applies the pricelist filter for a subcontractor's own scoped orders too", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "sub-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "sub-membership",
      role: "USER",
      permissions: [],
    });
    mocks.canCreateOrdersMock.mockReturnValue(false);
    mocks.orderFindManyMock.mockResolvedValue([]);

    const res = await GET(
      new Request(
        "http://localhost/api/orders?pricelistId=price-list-1&page=1&rowsPerPage=10",
      ),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          companyId: "company-1",
          subcontractorMembershipId: "sub-membership",
          priceListId: "price-list-1",
        }),
      }),
    );
  });

  it("GET filters orders by the selected custom pickup address id", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "admin-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "admin-membership",
      role: "ADMIN",
      permissions: [],
    });
    mocks.orderFindManyMock.mockResolvedValue([]);

    const res = await GET(
      new Request(
        "http://localhost/api/orders?customPickupAddressId=cpa-1&page=1&rowsPerPage=10",
      ),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          companyId: "company-1",
          customPickupAddressId: "cpa-1",
        }),
      }),
    );
  });

  it("POST returns 400 when product cards are missing", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({ productCards: [] }),
      }),
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "INVALID_PRODUCT_CARDS",
    });
  });

  it("POST returns 400 when an optional email is invalid", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          email: "not-an-email",
        }),
      }),
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "INVALID_EMAIL",
      message: "Enter a valid email address.",
    });
  });

  it("POST returns 400 when order number is missing", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          dnbDiscount: true,
        }),
      }),
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "ORDER_NUMBER_REQUIRED",
      message: "Order number is required.",
    });
  });

  it("POST lets owners and admins create an order without an order number", async () => {
    for (const role of ["OWNER", "ADMIN"] as const) {
      vi.clearAllMocks();
      mocks.canCreateOrdersMock.mockReturnValue(true);
      mocks.buildOrderSummariesMock.mockReturnValue({
        productsSummary: "Product summary",
        deliveryTypeSummary: "Delivery summary",
        servicesSummary: "Service summary",
      });
      mocks.buildOrderEventSnapshotMock.mockReturnValue({
        status: "processing",
        statusNotes: "",
      });
      mocks.createOrderCreatedEventMock.mockResolvedValue(undefined);
      mocks.reserveNextManualOrderNumberMock.mockResolvedValue(20000);
      mocks.createOrderNotificationMock.mockResolvedValue({
        id: "notification-1",
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
      });
      mocks.buildOrderItemsFromCardsMock.mockReturnValue([]);
      mocks.getBookingCatalogMock.mockResolvedValue({
        products: [],
        specialOptions: [],
      });
      mocks.membershipFindManyMock.mockResolvedValue([]);
      mocks.priceListFindFirstMock.mockResolvedValue({
        id: "selected-price-list",
      });
      mocks.orderNotificationFindFirstMock.mockResolvedValue(null);
      mocks.orderNotificationFindManyMock.mockResolvedValue([]);
      mocks.pendingFindManyMock.mockResolvedValue([]);
      mocks.pendingDeleteManyMock.mockResolvedValue({ count: 0 });
      mocks.orderCreateMock.mockResolvedValue({
        id: "order-1",
        companyId: "company-1",
        displayId: 20000,
        orderNumber: null,
        createdAt: new Date("2030-01-01T00:00:00.000Z"),
      });
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
        userId: `${role.toLowerCase()}-1`,
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
        id: `${role.toLowerCase()}-membership`,
        role,
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
          username: role.toLowerCase(),
          email: `${role.toLowerCase()}@example.com`,
      },
      permissions: [],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          dnbDiscount: true,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          orderNumber: null,
          dnbDiscount: true,
        }),
      }),
    );
    }
  });

  it("POST removes spaces from phone values before saving", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          phone: "+47 98 76 54 32",
          phoneTwo: "12 34 56 78",
          cashierPhone: "90 12 34 56",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          phone: "+4798765432",
          phoneTwo: "12345678",
          cashierPhone: "90123456",
        }),
      }),
    );
  });

  it("POST assigns manual app orders an internal display id and preserves the submitted company order number", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.reserveNextManualOrderNumberMock.mockResolvedValueOnce(20000);

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "SHOULD-NOT-BE-USED",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.reserveNextManualOrderNumberMock).toHaveBeenCalledWith("company-1");
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          legacyWordpressOrderId: null,
          displayId: 20000,
          orderNumber: "SHOULD-NOT-BE-USED",
        }),
      }),
    );
  });

  it("POST preserves cancelled orders' stored subcontractor price", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          status: "cancelled",
          priceSubcontractor: 700,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "cancelled",
          priceSubcontractor: 700,
        }),
      }),
    );
  });

  it("POST stores adjustment lines and derives the summed fields from them", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const adjustmentLines = [
      { id: "d1", kind: "discount", description: "Damaged box", amount: 500 },
      { id: "d2", kind: "discount", description: "Loyal customer", amount: 100 },
      { id: "e1", kind: "extra", description: "Stairs", amount: 250 },
    ];

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          rabatt: "1",
          adjustmentLines,
          priceExVat: 1000,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          rabatt: "600",
          leggTil: "250",
          subcontractorMinus: null,
          pricingSnapshot: expect.objectContaining({ adjustmentLines }),
        }),
      }),
    );
  });

  it("POST treats a bare +47 prefix as an empty optional phone field", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          phone: "+47",
          phoneTwo: "+47",
          cashierPhone: "+47",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          phone: null,
          phoneTwo: null,
          cashierPhone: null,
        }),
      }),
    );
  });

  it("POST lets admins choose the price list for a new order", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "admin-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock
      .mockResolvedValueOnce({
        id: "admin-membership",
        role: "ADMIN",
        membershipPriceLists: [{ priceListId: "admin-price-list" }],
        user: {
          username: "admin",
          email: "admin@example.com",
        },
        permissions: [],
      })
      .mockResolvedValueOnce({
        membershipPriceLists: [{ priceListId: "customer-price-list" }],
      });
    mocks.priceListFindFirstMock.mockResolvedValueOnce({
      id: "selected-price-list",
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          customerMembershipId: "customer-membership",
          priceListId: "selected-price-list",
          dnbDiscount: true,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.priceListFindFirstMock).toHaveBeenCalledWith({
      where: {
        id: "selected-price-list",
        isActive: true,
      },
      select: {
        id: true,
      },
    });
    expect(mocks.getBookingCatalogMock).toHaveBeenCalledWith(
      "selected-price-list",
    );
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          priceListId: "selected-price-list",
          dnbDiscount: true,
        }),
      }),
    );
  });

  it("POST lets users choose an assigned price list for a new order", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [
        { priceListId: "price-list-1" },
        { priceListId: "other-price-list" },
      ],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          priceListId: "other-price-list",
          dnbDiscount: true,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.priceListFindFirstMock).not.toHaveBeenCalled();
    expect(mocks.getBookingCatalogMock).toHaveBeenCalledWith("other-price-list");
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          priceListId: "other-price-list",
          dnbDiscount: false,
        }),
      }),
    );
  });

  it("POST rejects unassigned requested price lists for non-admin users", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          priceListId: "other-price-list",
        }),
      }),
    );

    expect(res.status).toBe(403);
    expect(mocks.getBookingCatalogMock).not.toHaveBeenCalled();
    expect(mocks.orderCreateMock).not.toHaveBeenCalled();
  });

  it("POST stores custom-time contact fields when requested", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          timeWindow: "08:30-10:00",
          contactCustomerForCustomTimeWindow: true,
          customTimeContactNote: "Call before confirming arrival window.",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          contactCustomerForCustomTimeWindow: true,
          customTimeContactNote: "Call before confirming arrival window.",
        }),
      }),
    );
  });

  it("POST stores a custom pickup address reference and its authoritative snapshot", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue({
      id: "cpa-1",
      name: "Power Storo",
      address: "Storo Storsenter 1, 0587 Oslo",
      latitude: 59.945,
      longitude: 10.7669,
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          customPickupAddressId: "cpa-1",
          // A manipulated client value here must be ignored — the server
          // always re-resolves the authoritative address/coordinates by id.
          pickupAddress: "Some other address the client typed",
        }),
      }),
    );

    expect(mocks.getVisibleCustomPickupAddressMock).toHaveBeenCalledWith(
      "cpa-1",
      "user-1",
      "company-1",
    );
    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customPickupAddressId: "cpa-1",
          customPickupAddressName: "Power Storo",
          pickupAddress: "Storo Storsenter 1, 0587 Oslo",
          pickupLatitude: 59.945,
          pickupLongitude: 10.7669,
        }),
      }),
    );
  });

  it("POST rejects a custom pickup address that isn't visible to the caller's store", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue(null);

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          customPickupAddressId: "cpa-unauthorized",
        }),
      }),
    );

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "PICKUP_ADDRESS_NOT_AVAILABLE",
    });
    expect(mocks.orderCreateMock).not.toHaveBeenCalled();
  });

  it("POST ignores a leftover custom pickup address id when the order has no pickup (install/return only)", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue({
      id: "cpa-1",
      name: "Power Storo",
      address: "Storo Storsenter 1, 0587 Oslo",
      latitude: 59.945,
      longitude: 10.7669,
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1", deliveryType: "INSTALL_ONLY" }],
          orderNumber: "PO-1",
          customPickupAddressId: "cpa-1",
          pickupAddress: "No shop pickup address",
          pickupLatitude: 59.945,
          pickupLongitude: 10.7669,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.getVisibleCustomPickupAddressMock).not.toHaveBeenCalled();
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pickupAddress: "No shop pickup address",
          customPickupAddressId: null,
          customPickupAddressName: null,
          pickupLatitude: null,
          pickupLongitude: null,
        }),
      }),
    );
  });

  it("POST rejects a blank pickup or delivery address from a non-admin", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    for (const body of [{ pickupAddress: "", deliveryAddress: "Delivery 1" }, { pickupAddress: "Pickup 1", deliveryAddress: "" }]) {
      const res = await POST(
        new Request("http://localhost/api/orders", {
          method: "POST",
          body: JSON.stringify({ productCards: [{ cardId: 1, productId: "product-1" }], orderNumber: "PO-1", ...body }),
        }),
      );

      expect(res.status).toBe(403);
      await expect(res.json()).resolves.toMatchObject({ ok: false, reason: "ADDRESS_REMOVAL_ADMIN_ONLY" });
    }

    expect(mocks.orderCreateMock).not.toHaveBeenCalled();
  });

  it("POST allows an admin to create an order with no pickup or delivery address", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          pickupAddress: "",
          deliveryAddress: "",
        }),
      }),
    );

    expect(res.status).toBe(200);
  });

  it("POST ignores a leftover custom return address id when the return address is empty", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue({
      id: "cra-1",
      name: "Power Retur",
      address: "Retur Storo, 0587 Oslo",
      latitude: 59.9,
      longitude: 10.7,
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          customReturnAddressId: "cra-1",
          returnAddress: "",
          returnLatitude: 59.9,
          returnLongitude: 10.7,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.getVisibleCustomPickupAddressMock).not.toHaveBeenCalled();
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          returnAddress: null,
          customReturnAddressId: null,
          customReturnAddressName: null,
          returnLatitude: null,
          returnLongitude: null,
        }),
      }),
    );
  });

  it("POST leaves the custom pickup address reference and snapshot fields empty for a normal searched address", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          pickupAddress: "Some normal searched address",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.getVisibleCustomPickupAddressMock).not.toHaveBeenCalled();
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customPickupAddressId: null,
          customPickupAddressName: null,
          pickupAddress: "Some normal searched address",
          pickupLatitude: null,
          pickupLongitude: null,
        }),
      }),
    );
  });

  it("POST keeps a manually-submitted pickup/return/delivery coordinate for a normal searched address", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          pickupAddress: "Some normal searched address",
          pickupLatitude: 59.9,
          pickupLongitude: 10.7,
          returnAddress: "Some other searched address",
          returnLatitude: 60.1,
          returnLongitude: 11.1,
          deliveryAddress: "Delivery address",
          deliveryLatitude: 59.8,
          deliveryLongitude: 10.6,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pickupLatitude: 59.9,
          pickupLongitude: 10.7,
          returnLatitude: 60.1,
          returnLongitude: 11.1,
          deliveryLatitude: 59.8,
          deliveryLongitude: 10.6,
        }),
      }),
    );
  });

  it("POST drops an out-of-range manually-submitted coordinate", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          deliveryAddress: "Delivery address",
          deliveryLatitude: 999,
          deliveryLongitude: 10.6,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          deliveryLatitude: null,
          deliveryLongitude: 10.6,
        }),
      }),
    );
  });

  it("POST stores an extra pickup's saved-address reference and its authoritative snapshot", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue({
      id: "cpa-2",
      name: "Power Slependen",
      address: "Slependen 1, 1341 Slependen",
      latitude: 59.85,
      longitude: 10.45,
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          extraPickups: [
            {
              address: "Some other address the client typed",
              phone: "",
              email: "",
              sendEmail: true,
              customPickupAddressId: "cpa-2",
            },
          ],
        }),
      }),
    );

    expect(mocks.getVisibleCustomPickupAddressMock).toHaveBeenCalledWith("cpa-2", "user-1", "company-1");
    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          extraPickupAddress: ["Slependen 1, 1341 Slependen"],
          extraPickupContacts: [
            expect.objectContaining({
              address: "Slependen 1, 1341 Slependen",
              customPickupAddressId: "cpa-2",
              customPickupAddressName: "Power Slependen",
              latitude: 59.85,
              longitude: 10.45,
            }),
          ],
        }),
      }),
    );
  });

  it("POST rejects an extra pickup's saved address that isn't visible to the caller's store", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue(null);

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          extraPickups: [
            {
              address: "Store 2",
              phone: "",
              email: "",
              sendEmail: true,
              customPickupAddressId: "cpa-unauthorized",
            },
          ],
        }),
      }),
    );

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "PICKUP_ADDRESS_NOT_AVAILABLE",
    });
    expect(mocks.orderCreateMock).not.toHaveBeenCalled();
  });

  it("POST sends an internal notification email after a successful create", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "Power Grunerlokka",
        email: "power@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.buildOrderItemsFromCardsMock.mockReturnValue([
      {
        cardId: 1,
        productId: "product-1",
        productCode: "PROD-1",
        productName: "Oppvaskmaskin",
        deliveryType: "Innbaering",
        itemType: "EXTRA_OPTION",
        optionId: "option-1",
        optionCode: "INDOOR",
        optionLabel: "Innbaering",
        quantity: 1,
        customerPriceCents: 66900,
        subcontractorPriceCents: 0,
      },
    ]);

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          customerLabel: "Power Grunerlokka",
          deliveryDate: "2026-04-09",
          pickupAddress: "Pickup 1",
          deliveryAddress: "Delivery 1",
          orderNumber: "11340837806",
          priceExVat: 3699,
          status: "processing",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.sendOrderNotificationEmailMock).toHaveBeenCalledTimes(1);
    expect(mocks.sendOrderNotificationEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "created",
        order: expect.objectContaining({
          orderNumber: "PO-1",
          customerLabel: "Power Grunerlokka",
        }),
      }),
    );
  });

  it("POST skips order notification emails when company order emails are disabled", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      company: {
        orderEmailsEnabled: false,
      },
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          customerLabel: "Power Grunerlokka",
          deliveryDate: "2026-04-09",
          pickupAddress: "Pickup 1",
          deliveryAddress: "Delivery 1",
          orderNumber: "11340837806",
          priceExVat: 3699,
          status: "processing",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.sendOrderNotificationEmailMock).not.toHaveBeenCalled();
    expect(mocks.sendExtraPickupNotificationEmailMock).not.toHaveBeenCalled();
  });

  it("POST skips all order notification emails when dontSendEmail is selected", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      company: {
        orderEmailsEnabled: true,
      },
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderCreateMock.mockResolvedValueOnce({
      id: "order-1",
      companyId: "company-1",
      displayId: 20000,
      orderNumber: "PO-1",
      createdAt: new Date("2030-01-01T00:00:00.000Z"),
      dontSendEmail: true,
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          customerLabel: "Power Grunerlokka",
          deliveryDate: "2026-04-09",
          pickupAddress: "Pickup 1",
          deliveryAddress: "Delivery 1",
          orderNumber: "11340837806",
          priceExVat: 3699,
          status: "processing",
          dontSendEmail: true,
          extraPickups: [
            {
              address: "Store 2",
              phone: "+47 98 76 54 32",
              email: "pickup@example.com",
              sendEmail: true,
            },
          ],
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          dontSendEmail: true,
        }),
      }),
    );
    expect(mocks.sendOrderNotificationEmailMock).not.toHaveBeenCalled();
    expect(mocks.sendExtraPickupNotificationEmailMock).not.toHaveBeenCalled();
  });

  it("POST creates an order notification when extra pickups are present", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
          deliveryDate: "2026-08-01",
          extraPickups: [
            {
              address: "Store 2",
              phone: "",
              email: "",
              sendEmail: false,
            },
          ],
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.createOrderNotificationMock).toHaveBeenCalledTimes(1);
    expect(mocks.createOrderNotificationMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        orderId: "order-1",
        companyId: "company-1",
        type: "MANUAL_REVIEW",
        title: "Extra pickup notification",
        message: expect.stringContaining(
          "Please contact store for extra pickup.",
        ),
      }),
    );
  });

  it("POST preserves pending attachment categories when creating order attachments", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: {
        username: "creator",
        email: "creator@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.pendingFindManyMock.mockResolvedValue([
      {
        id: "pending-1",
        category: "RECEIPT",
        filename: "receipt.pdf",
        mimeType: "application/pdf",
        sizeBytes: 42,
        storagePath: "/uploads/pending-orders/user-1/receipt.pdf",
      },
    ]);

    const res = await POST(
      new Request("http://localhost/api/orders", {
        method: "POST",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          orderNumber: "PO-1",
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mocks.orderAttachmentCreateMock).toHaveBeenCalledWith({
      data: {
        orderId: "order-1",
        category: "RECEIPT",
        filename: "receipt.pdf",
        mimeType: "application/pdf",
        sizeBytes: 42,
        storagePath: "/uploads/pending-orders/user-1/receipt.pdf",
      },
    });
  });
});
