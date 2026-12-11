import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getAuthenticatedSessionMock: vi.fn(),
  canEditOrdersMock: vi.fn(),
  getBookingCatalogMock: vi.fn(),
  getWebsiteOrderCatalogMock: vi.fn(),
  buildOrderSummariesMock: vi.fn(),
  buildOrderItemsFromCardsMock: vi.fn(),
  buildOrderEventSnapshotMock: vi.fn(),
  diffOrderEventSnapshotsMock: vi.fn(),
  createOrderStatusChangedEventMock: vi.fn(),
  createOrderUpdatedEventMock: vi.fn(),
  sendOrderNotificationEmailMock: vi.fn(),
  sendExtraPickupNotificationEmailMock: vi.fn(),
  createOrderNotificationMock: vi.fn(),
  resolveOutdatedCapacityNotificationsMock: vi.fn(),
  resolveAllOrderNotificationsMock: vi.fn(),
  membershipFindFirstMock: vi.fn(),
  cancelledOrderPartnerDataMock: vi.fn(),
  priceListFindUniqueMock: vi.fn(),
  orderFindFirstMock: vi.fn(),
  orderDeleteManyMock: vi.fn(),
  orderUpdateMock: vi.fn(),
  orderNotificationFindFirstMock: vi.fn(),
  orderNotificationFindManyMock: vi.fn(),
  transactionMock: vi.fn(),
  getVisibleCustomPickupAddressMock: vi.fn(),
}));

// The plumber alert reads order lines this mock prisma doesn't have; it has its own tests.
vi.mock("@/lib/orders/alerts/plumberAlert", () => ({ createPlumberAlert: vi.fn(), buildPlumberAlert: vi.fn(), findPlumberWork: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedSession: mocks.getAuthenticatedSessionMock,
}));

vi.mock("@/lib/users/orderAccess", () => ({
  canEditOrders: mocks.canEditOrdersMock,
}));

vi.mock("@/lib/orders/buildOrderSummaries", () => ({
  buildOrderSummaries: mocks.buildOrderSummariesMock,
}));

vi.mock("@/lib/orders/buildOrderItemsFromCards", () => ({
  buildOrderItemsFromCards: mocks.buildOrderItemsFromCardsMock,
}));

vi.mock("@/lib/booking/catalog/getBookingCatalog", () => ({
  getBookingCatalog: mocks.getBookingCatalogMock,
}));

vi.mock("@/lib/content/websiteOrderCatalog", () => ({
  getWebsiteOrderCatalog: mocks.getWebsiteOrderCatalogMock,
}));

vi.mock("@/lib/orders/orderEvents", () => ({
  buildOrderEventSnapshot: mocks.buildOrderEventSnapshotMock,
  diffOrderEventSnapshots: mocks.diffOrderEventSnapshotsMock,
  createOrderStatusChangedEvent: mocks.createOrderStatusChangedEventMock,
  createOrderUpdatedEvent: mocks.createOrderUpdatedEventMock,
}));

vi.mock("@/lib/orders/orderNotificationEmail", () => ({
  sendOrderNotificationEmail: mocks.sendOrderNotificationEmailMock,
  sendExtraPickupNotificationEmail: mocks.sendExtraPickupNotificationEmailMock,
}));

vi.mock("@/lib/orders/orderNotifications", () => ({
  createOrderNotification: mocks.createOrderNotificationMock,
  resolveAllOrderNotifications: mocks.resolveAllOrderNotificationsMock,
  resolveOutdatedCapacityNotifications:
    mocks.resolveOutdatedCapacityNotificationsMock,
}));

vi.mock("@/lib/orders/cancelledOrderPartner", () => ({
  cancelledOrderPartnerData: mocks.cancelledOrderPartnerDataMock,
}));

vi.mock("@/lib/pickupAddresses/visibility", () => ({
  getVisibleCustomPickupAddress: mocks.getVisibleCustomPickupAddressMock,
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    membership: {
      findFirst: mocks.membershipFindFirstMock,
    },
    priceList: {
      findUnique: mocks.priceListFindUniqueMock,
    },
    order: {
      findFirst: mocks.orderFindFirstMock,
      deleteMany: mocks.orderDeleteManyMock,
    },
    orderNotification: {
      findFirst: mocks.orderNotificationFindFirstMock,
      findMany: mocks.orderNotificationFindManyMock,
    },
    $transaction: mocks.transactionMock,
  },
}));

import { DELETE, GET, PATCH } from "./route";

describe("routes in /api/orders/[orderId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canEditOrdersMock.mockReturnValue(true);
    mocks.getBookingCatalogMock.mockResolvedValue({
      products: [],
      specialOptions: [],
    });
    mocks.priceListFindUniqueMock.mockResolvedValue({
      id: "default-price-list-id",
    });
    mocks.buildOrderSummariesMock.mockReturnValue({
      productsSummary: "Product summary",
      deliveryTypeSummary: "Delivery summary",
      servicesSummary: "Service summary",
    });
    mocks.buildOrderEventSnapshotMock.mockImplementation((value) => value);
    mocks.diffOrderEventSnapshotsMock.mockReturnValue([]);
    mocks.createOrderStatusChangedEventMock.mockResolvedValue(undefined);
    mocks.createOrderUpdatedEventMock.mockResolvedValue(undefined);
    mocks.resolveAllOrderNotificationsMock.mockResolvedValue(undefined);
    mocks.resolveOutdatedCapacityNotificationsMock.mockResolvedValue(undefined);
    mocks.createOrderNotificationMock.mockResolvedValue({
      id: "notification-1",
      createdAt: new Date("2030-01-01T00:00:00.000Z"),
    });
    mocks.orderNotificationFindFirstMock.mockResolvedValue(null);
    mocks.orderNotificationFindManyMock.mockResolvedValue([]);
    mocks.buildOrderItemsFromCardsMock.mockReturnValue([]);
    mocks.orderUpdateMock.mockResolvedValue({ id: "order-1" });
    mocks.cancelledOrderPartnerDataMock.mockResolvedValue({});
    mocks.transactionMock.mockImplementation(async (callback) =>
      callback({
        order: {
          update: mocks.orderUpdateMock,
        },
        orderItem: {
          deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
          create: vi.fn().mockResolvedValue({ id: "item-1" }),
        },
      }),
    );
  });

  it("GET returns 404 when the order does not exist", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.orderFindFirstMock.mockResolvedValue(null);

    const res = await GET(new Request("http://localhost/api/orders/order-1"), {
      params: Promise.resolve({ orderId: "order-1" }),
    });

    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "NOT_FOUND",
    });
  });

  it("GET rebuilds legacy extra pickups from wordpress raw meta when contacts are missing", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      productCardsSnapshot: [],
      orderNumber: "11191323551",
      description: "",
      modelNr: "",
      deliveryDate: "2026-04-25",
      timeWindow: "10:00-16:00",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: "",
      pickupAddress: "Pickup 1",
      extraPickupAddress: [],
      extraPickupContacts: null,
      legacyWordpressRawMeta: {
        field_68248234acd3e: [
          { field_68248274acd3f: "Pickup 2" },
          { pickup: "Pickup 3" },
        ],
      },
      deliveryAddress: "Delivery 1",
      returnAddress: "",
      drivingDistance: "",
      customerName: "Customer",
      customerLabel: "Customer",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      floorNo: "",
      lift: "",
      cashierName: "",
      cashierPhone: "",
      subcontractorMembershipId: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      statusNotes: "",
      status: "processing",
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      lastEditedByMembershipId: "",
      createdByMembership: null,
      lastEditedByMembership: null,
    });

    const res = await GET(new Request("http://localhost/api/orders/order-1"), {
      params: Promise.resolve({ orderId: "order-1" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      order: {
        extraPickupAddress: ["Pickup 2", "Pickup 3"],
        extraPickups: [
          {
            address: "Pickup 2",
            phone: "",
            email: "",
            sendEmail: true,
          },
          {
            address: "Pickup 3",
            phone: "",
            email: "",
            sendEmail: true,
          },
        ],
      },
    });
  });

  it("GET preserves saved return selections when a return address exists", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.getBookingCatalogMock.mockResolvedValueOnce({
      products: [],
      specialOptions: [
        {
          id: "return-store-id",
          type: "return",
          code: "RETURNSTORE",
          label: "Retur til butikk",
          description: "Return to store",
          customerPrice: "300",
          subcontractorPrice: "200",
          effectiveCustomerPrice: "300",
          active: true,
        },
        {
          id: "return-rec-id",
          type: "return",
          code: "RETURNREC",
          label: "Retur til gjenvinning",
          description: "Return to recycling",
          customerPrice: "250",
          subcontractorPrice: "150",
          effectiveCustomerPrice: "250",
          active: true,
        },
      ],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      legacyWordpressOrderId: 3954,
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      productCardsSnapshot: [
        {
          cardId: 1,
          productId: "product-1",
          modelNumber: "",
          deliveryType: "INDOOR",
          amount: 1,
          peopleCount: 1,
          hoursInput: 1,
          selectedInstallOptionIds: [],
          selectedExtraOptionIds: [],
          selectedReturnOptionId: "return-rec-id",
          demontEnabled: false,
          selectedTimeOptionIds: [],
          extraTimeHours: 0.5,
          extraPalletEnabled: false,
          extraPalletQty: 1,
          etterEnabled: false,
          etterQty: 1,
          customSectionSelections: [],
        },
      ],
      orderNumber: "11191323551",
      description: "",
      modelNr: "",
      deliveryDate: "2026-04-25",
      timeWindow: "",
      expressDelivery: true,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: "",
      pickupAddress: "Pickup 1",
      extraPickupAddress: [],
      extraPickupContacts: null,
      legacyWordpressRawMeta: {
        returadresse: "POWER Slependen, Nesbruveien 33, 1396 Hvalstad, Norway",
      },
      deliveryAddress: "Delivery 1",
      returnAddress: "POWER Slependen, Nesbruveien 33, 1396 Hvalstad, Norway",
      drivingDistance: "",
      customerName: "Customer",
      customerLabel: "Customer",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      floorNo: "",
      lift: "",
      cashierName: "",
      cashierPhone: "",
      subcontractorMembershipId: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      statusNotes: "",
      status: "processing",
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      lastEditedByMembershipId: "",
      createdByMembership: null,
      lastEditedByMembership: null,
    });

    const res = await GET(new Request("http://localhost/api/orders/order-1"), {
      params: Promise.resolve({ orderId: "order-1" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      order: {
        priceListId: "price-list-1",
        productCards: [
          expect.objectContaining({
            cardId: 1,
            selectedReturnOptionId: "return-rec-id",
          }),
        ],
      },
    });
  });

  it("GET returns saved address coordinates and the saved return location so editing doesn't wipe them", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      legacyWordpressOrderId: null,
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      productCardsSnapshot: [],
      orderNumber: "11191323551",
      description: "",
      modelNr: "",
      deliveryDate: "2026-04-25",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: "",
      pickupAddress: "Pickup 1",
      customPickupAddressId: null,
      customPickupAddressName: null,
      pickupLatitude: 59.9,
      pickupLongitude: 10.7,
      extraPickupAddress: [],
      extraPickupContacts: null,
      legacyWordpressRawMeta: null,
      deliveryAddress: "Delivery 1",
      deliveryLatitude: 59.8,
      deliveryLongitude: 10.6,
      returnAddress: "Return 1",
      customReturnAddressId: "cra-1",
      returnLatitude: 59.7,
      returnLongitude: 10.5,
      drivingDistance: "",
      customerName: "Customer",
      customerLabel: "Customer",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      floorNo: "",
      lift: "",
      cashierName: "",
      cashierPhone: "",
      subcontractorMembershipId: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      statusNotes: "",
      status: "processing",
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      lastEditedByMembershipId: "",
      createdByMembership: null,
      lastEditedByMembership: null,
    });

    const res = await GET(new Request("http://localhost/api/orders/order-1"), {
      params: Promise.resolve({ orderId: "order-1" }),
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      order: {
        pickupLatitude: 59.9,
        pickupLongitude: 10.7,
        deliveryLatitude: 59.8,
        deliveryLongitude: 10.6,
        returnLatitude: 59.7,
        returnLongitude: 10.5,
        customReturnAddressId: "cra-1",
      },
    });
  });

  it("GET logs who opened the order in the service log's [activity] trail", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      email: "ola@otman.no",
      activeCompanyId: "company-1",
      activeCompanySlug: "otman",
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      legacyWordpressOrderId: null,
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      productCardsSnapshot: [],
      extraPickupAddress: [],
      extraPickupContacts: null,
      legacyWordpressRawMeta: null,
      status: "processing",
      createdByMembership: null,
      lastEditedByMembership: null,
      createdAt: new Date("2026-09-01T10:00:00.000Z"),
    });

    const res = await GET(new Request("http://localhost/api/orders/order-1"), {
      params: Promise.resolve({ orderId: "order-1" }),
    });

    expect(res.status).toBe(200);
    expect(log).toHaveBeenCalledWith("[activity] user=ola@otman.no company=otman OPEN order #20001");
    log.mockRestore();
  });

  it("GET logs nothing when the order isn't there", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    mocks.getAuthenticatedSessionMock.mockResolvedValue({ userId: "user-1", email: "ola@otman.no", activeCompanyId: "company-1" });
    mocks.orderFindFirstMock.mockResolvedValue(null);

    await GET(new Request("http://localhost/api/orders/order-1"), { params: Promise.resolve({ orderId: "order-1" }) });

    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("GET returns createdAt so the editor can pick the km pricing rule for the order", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      legacyWordpressOrderId: null,
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      productCardsSnapshot: [],
      extraPickupAddress: [],
      extraPickupContacts: null,
      legacyWordpressRawMeta: null,
      drivingDistance: "30 km",
      status: "processing",
      createdByMembership: null,
      lastEditedByMembership: null,
      createdAt: new Date("2026-09-01T10:00:00.000Z"),
    });

    const res = await GET(new Request("http://localhost/api/orders/order-1"), {
      params: Promise.resolve({ orderId: "order-1" }),
    });

    expect(res.status).toBe(200);
    expect(mocks.orderFindFirstMock).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({ createdAt: true }),
      }),
    );
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      order: { createdAt: "2026-09-01T10:00:00.000Z" },
    });
  });

  it("PATCH returns 400 when product cards are missing", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: {
        username: "admin",
        email: "admin@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({ productCards: [] }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "INVALID_PRODUCT_CARDS",
    });
  });

  it("PATCH returns 400 when an optional phone is invalid", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: {
        username: "admin",
        email: "admin@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      pickupAddress: "",
      extraPickupAddress: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          phone: "abc123",
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "INVALID_PHONE",
      message: "Phone number contains invalid characters.",
    });
  });

  it("PATCH returns 400 when an extra pickup email is invalid", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: {
        username: "admin",
        email: "admin@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "",
      extraPickupAddress: [],
      extraPickupContacts: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          extraPickups: [
            { address: "Store 2", phone: "+47 98 76 54 32", email: "bad" },
          ],
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "INVALID_EXTRA_PICKUP_CONTACT",
      message: "Extra pickup 1: Enter a valid email address.",
    });
  });

  it("PATCH sends an internal notification email after a successful update", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: {
        username: "admin",
        email: "admin@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      orderNumber: "11191323551",
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
    });
    mocks.buildOrderItemsFromCardsMock.mockReturnValue([
      {
        cardId: 1,
        productId: "product-1",
        productCode: "PROD-1",
        productName: "Kjoleskap/ Kombiskap",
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

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          customerLabel: "POWER Slependen",
          orderNumber: "11191323551",
          status: "ferdig",
          priceExVat: 1019,
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.sendOrderNotificationEmailMock).toHaveBeenCalledTimes(1);
    expect(mocks.sendOrderNotificationEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "updated",
        order: expect.objectContaining({
          orderNumber: "11191323551",
          customerLabel: "POWER Slependen",
          status: "ferdig",
        }),
      }),
    );
  });

  it("PATCH skips order notification emails when company order emails are disabled", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      company: {
        orderEmailsEnabled: false,
      },
      user: {
        username: "admin",
        email: "admin@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      orderNumber: "11191323551",
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          customerLabel: "POWER Slependen",
          orderNumber: "11191323551",
          status: "ferdig",
          priceExVat: 1019,
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.sendOrderNotificationEmailMock).not.toHaveBeenCalled();
    expect(mocks.sendExtraPickupNotificationEmailMock).not.toHaveBeenCalled();
  });

  it("PATCH creates an order notification when extra pickups change", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: {
        username: "admin",
        email: "admin@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "2026-08-01",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "Store 1",
      extraPickupAddress: [],
      extraPickupContacts: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          extraPickups: [
            {
              address: "Store 2",
              phone: "+47 98 76 54 32",
              email: "",
              sendEmail: false,
            },
          ],
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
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
      }),
    );
  });

  it("PATCH stores custom-time contact fields when requested", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: {
        username: "admin",
        email: "admin@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "",
      extraPickupAddress: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          contactCustomerForCustomTimeWindow: true,
          customTimeContactNote: "Call and confirm evening slot.",
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          contactCustomerForCustomTimeWindow: true,
          customTimeContactNote: "Call and confirm evening slot.",
        }),
      }),
    );
  });

  it("PATCH keeps manually-submitted pickup/return/delivery coordinates for normal searched addresses", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: {
        username: "admin",
        email: "admin@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "",
      extraPickupAddress: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          pickupAddress: "Some normal searched address",
          customPickupAddressId: null,
          pickupLatitude: 59.9,
          pickupLongitude: 10.7,
          returnAddress: "Some other searched address",
          customReturnAddressId: null,
          returnLatitude: 60.1,
          returnLongitude: 11.1,
          deliveryAddress: "Delivery address",
          deliveryLatitude: 59.8,
          deliveryLongitude: 10.6,
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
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

  it("PATCH resolves a custom pickup address server-side and overrides the client-submitted address", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "Some normal searched address",
      customPickupAddressId: null,
      customPickupAddressName: null,
      pickupLatitude: null,
      pickupLongitude: null,
      extraPickupAddress: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue({
      id: "cpa-1",
      name: "Power Storo",
      address: "Storo Storsenter 1, 0587 Oslo",
      latitude: 59.945,
      longitude: 10.7669,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          customPickupAddressId: "cpa-1",
          pickupAddress: "Address the client tried to submit directly",
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(mocks.getVisibleCustomPickupAddressMock).toHaveBeenCalledWith("cpa-1", "user-1", "company-1");
    expect(res.status).toBe(200);
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pickupAddress: "Storo Storsenter 1, 0587 Oslo",
          customPickupAddressId: "cpa-1",
          customPickupAddressName: "Power Storo",
          pickupLatitude: 59.945,
          pickupLongitude: 10.7669,
        }),
      }),
    );
  });

  it("PATCH ignores a leftover custom pickup address id when the order has no pickup (install/return only)", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 22593,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "Storo Storsenter 1, 0587 Oslo",
      customPickupAddressId: "cpa-1",
      customPickupAddressName: "Power Storo",
      pickupLatitude: 59.945,
      pickupLongitude: 10.7669,
      extraPickupAddress: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue({
      id: "cpa-1",
      name: "Power Storo",
      address: "Storo Storsenter 1, 0587 Oslo",
      latitude: 59.945,
      longitude: 10.7669,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          customPickupAddressId: "cpa-1",
          pickupAddress: "No shop pickup address",
          pickupLatitude: 59.945,
          pickupLongitude: 10.7669,
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.getVisibleCustomPickupAddressMock).not.toHaveBeenCalled();
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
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

  it("PATCH records cleared pickup/delivery/return addresses in the history snapshot and notification instead of keeping the old ones (also other text fields)", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 22593,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "Old name",
      deliveryDate: "2026-05-01",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "Old pickup",
      customPickupAddressId: null,
      customPickupAddressName: null,
      pickupLatitude: null,
      pickupLongitude: null,
      extraPickupAddress: [],
      deliveryAddress: "Old delivery",
      returnAddress: "Old return",
      drivingDistance: "",
      phone: "12345678",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "Old description",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          pickupAddress: "",
          deliveryAddress: "",
          returnAddress: "",
          description: "",
          customerName: "",
          deliveryDate: "",
          phone: "",
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    const cleared = {
      pickupAddress: null,
      deliveryAddress: null,
      returnAddress: null,
      description: null,
      customerName: null,
      deliveryDate: null,
      phone: null,
    };

    expect(res.status).toBe(200);
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining(cleared) }),
    );
    expect(mocks.buildOrderEventSnapshotMock).toHaveBeenCalledWith(expect.objectContaining(cleared));
    expect(mocks.sendOrderNotificationEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        order: expect.objectContaining({
          pickupAddress: null,
          deliveryAddress: null,
          returnAddress: null,
          description: null,
          customerName: null,
          deliveryDate: null,
        }),
      }),
    );
  });

  it("PATCH rejects a non-admin removing the pickup or delivery address, but lets an admin do it", async () => {
    const storedOrder = {
      id: "order-1",
      companyId: "company-1",
      displayId: 22593,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      description: "",
      deliveryDate: "2026-05-01",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "Old pickup",
      extraPickupAddress: [],
      deliveryAddress: "Old delivery",
      returnAddress: "",
      gsmLastTaskState: null,
    };

    mocks.getAuthenticatedSessionMock.mockResolvedValue({ userId: "user-1", activeCompanyId: "company-1" });
    mocks.orderFindFirstMock.mockResolvedValue(storedOrder);

    const patch = (body: Record<string, unknown>) =>
      PATCH(
        new Request("http://localhost/api/orders/order-1", {
          method: "PATCH",
          body: JSON.stringify({ productCards: [{ cardId: 1, productId: "product-1" }], ...body }),
        }),
        { params: Promise.resolve({ orderId: "order-1" }) },
      );

    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "USER",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "creator", email: "creator@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    for (const body of [{ pickupAddress: "", deliveryAddress: "Old delivery" }, { pickupAddress: "Old pickup", deliveryAddress: "" }]) {
      const res = await patch(body);

      expect(res.status).toBe(403);
      await expect(res.json()).resolves.toMatchObject({ ok: false, reason: "ADDRESS_REMOVAL_ADMIN_ONLY" });
    }

    expect(mocks.orderUpdateMock).not.toHaveBeenCalled();

    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      membershipPriceLists: [{ priceListId: "price-list-1" }],
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });

    const adminRes = await patch({ pickupAddress: "", deliveryAddress: "" });

    expect(adminRes.status).toBe(200);
  });

  it("PATCH keeps stored values in the history snapshot for fields the request doesn't mention", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 22593,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "Old name",
      description: "Old description",
      deliveryDate: "2026-05-01",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "Old pickup",
      extraPickupAddress: [],
      deliveryAddress: "Old delivery",
      returnAddress: "",
      gsmLastTaskState: null,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({ productCards: [{ cardId: 1, productId: "product-1" }] }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.buildOrderEventSnapshotMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        pickupAddress: "Old pickup",
        deliveryAddress: "Old delivery",
        description: "Old description",
        customerName: "Old name",
        deliveryDate: "2026-05-01",
      }),
    );
  });

  it("PATCH ignores a leftover custom return address id when the return address is empty", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 22593,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "Old name",
      deliveryDate: "2026-05-01",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "Pickup",
      customPickupAddressId: null,
      customPickupAddressName: null,
      pickupLatitude: null,
      pickupLongitude: null,
      extraPickupAddress: [],
      deliveryAddress: "Delivery",
      returnAddress: "Retur Storo, 0587 Oslo",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue({
      id: "cra-1",
      name: "Power Retur",
      address: "Retur Storo, 0587 Oslo",
      latitude: 59.9,
      longitude: 10.7,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          returnAddress: "",
          customReturnAddressId: "cra-1",
          returnLatitude: 59.9,
          returnLongitude: 10.7,
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.getVisibleCustomPickupAddressMock).not.toHaveBeenCalled();
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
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

  it("PATCH rejects a custom pickup address that isn't visible to the caller's store", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "Some normal searched address",
      customPickupAddressId: null,
      customPickupAddressName: null,
      pickupLatitude: null,
      pickupLongitude: null,
      extraPickupAddress: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue(null);

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          customPickupAddressId: "cpa-unauthorized",
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "PICKUP_ADDRESS_NOT_AVAILABLE",
    });
    expect(mocks.orderUpdateMock).not.toHaveBeenCalled();
  });

  it("PATCH resolves an extra pickup's saved address server-side and overrides the client-submitted address", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "Some normal searched address",
      customPickupAddressId: null,
      customPickupAddressName: null,
      pickupLatitude: null,
      pickupLongitude: null,
      extraPickupAddress: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue({
      id: "cpa-2",
      name: "Power Slependen",
      address: "Slependen 1, 1341 Slependen",
      latitude: 59.85,
      longitude: 10.45,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          extraPickups: [
            {
              address: "Address the client tried to submit directly",
              phone: "",
              email: "",
              sendEmail: true,
              customPickupAddressId: "cpa-2",
            },
          ],
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(mocks.getVisibleCustomPickupAddressMock).toHaveBeenCalledWith("cpa-2", "user-1", "company-1");
    expect(res.status).toBe(200);
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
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

  it("PATCH preserves an extra pickup's saved warehouse name/phone when the request doesn't touch extraPickups at all", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      orderNumber: "11191323551",
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      extraPickupAddress: ["Slependen 1, 1341 Slependen"],
      extraPickupContacts: [
        {
          address: "Slependen 1, 1341 Slependen",
          phone: "",
          email: "",
          sendEmail: true,
          customPickupAddressId: "cpa-2",
          customPickupAddressName: "Power Slependen",
          customPickupAddressPhone: "22334455",
          latitude: 59.85,
          longitude: 10.45,
        },
      ],
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          licensePlate: "AB12345",
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.getVisibleCustomPickupAddressMock).not.toHaveBeenCalled();
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          extraPickupContacts: [
            expect.objectContaining({
              customPickupAddressId: "cpa-2",
              customPickupAddressName: "Power Slependen",
              customPickupAddressPhone: "22334455",
            }),
          ],
        }),
      }),
    );
  });

  it("PATCH rejects an extra pickup's saved address that isn't visible to the caller's store", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "Some normal searched address",
      customPickupAddressId: null,
      customPickupAddressName: null,
      pickupLatitude: null,
      pickupLongitude: null,
      extraPickupAddress: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });
    mocks.getVisibleCustomPickupAddressMock.mockResolvedValue(null);

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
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
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "PICKUP_ADDRESS_NOT_AVAILABLE",
    });
    expect(mocks.orderUpdateMock).not.toHaveBeenCalled();
  });

  it("PATCH clears the custom-time contact note when the checkbox is turned off", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: {
        username: "admin",
        email: "admin@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "processing",
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: true,
      customTimeContactNote: "Existing note",
      pickupAddress: "",
      extraPickupAddress: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          contactCustomerForCustomTimeWindow: false,
          customTimeContactNote: "",
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          contactCustomerForCustomTimeWindow: false,
          customTimeContactNote: null,
        }),
      }),
    );
    expect(mocks.buildOrderEventSnapshotMock).toHaveBeenCalledWith(
      expect.objectContaining({
        contactCustomerForCustomTimeWindow: false,
        customTimeContactNote: null,
      }),
    );
  });

  it("PATCH keeps manual discount fields when status changes from cancelled to another status", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: {
        username: "admin",
        email: "admin@example.com",
      },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "cancelled",
      completedAt: null,
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "",
      extraPickupAddress: [],
      extraPickupContacts: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      extraWorkMinutes: 0,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "999",
      leggTil: "",
      subcontractorMinus: "500",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          status: "active",
          rabatt: "999",
          priceExVat: 0,
          priceSubcontractor: 500,
          subcontractorMinus: "500",
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "active",
          rabatt: "999",
          subcontractorMinus: "500",
          priceSubcontractor: 500,
        }),
      }),
    );
    expect(mocks.buildOrderEventSnapshotMock).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "active",
        rabatt: "999",
        subcontractorMinus: "500",
        priceSubcontractor: 500,
      }),
    );
  });

  it("PATCH stores adjustment lines and derives the summed fields from them", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      priceListId: "price-list-1",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      companyId: "company-1",
      displayId: 20001,
      orderNumber: "11191323551",
      productCardsSnapshot: [],
      priceListId: "price-list-1",
      customerMembershipId: "membership-2",
      customerLabel: "POWER Slependen",
      createdAt: new Date("2026-04-01T00:00:00.000Z"),
      status: "active",
      completedAt: null,
      statusNotes: "",
      customerName: "",
      deliveryDate: "",
      timeWindow: "",
      expressDelivery: false,
      contactCustomerForCustomTimeWindow: false,
      customTimeContactNote: null,
      pickupAddress: "",
      extraPickupAddress: [],
      extraPickupContacts: [],
      deliveryAddress: "",
      returnAddress: "",
      drivingDistance: "",
      phone: "",
      phoneTwo: "",
      email: "",
      customerComments: "",
      description: "",
      productsSummary: "",
      deliveryTypeSummary: "",
      servicesSummary: "",
      cashierName: "",
      cashierPhone: "",
      subcontractor: "",
      driver: "",
      secondDriver: "",
      driverInfo: "",
      licensePlate: "",
      deviation: "",
      feeExtraWork: false,
      extraWorkMinutes: 0,
      feeAddToOrder: false,
      dontSendEmail: false,
      priceExVat: 0,
      priceSubcontractor: 0,
      rabatt: "",
      leggTil: "",
      subcontractorMinus: "",
      subcontractorPlus: "",
      gsmLastTaskState: null,
    });

    const adjustmentLines = [
      { id: "d1", kind: "discount", description: "Damaged box", amount: 500 },
      { id: "d2", kind: "discount", description: "Late delivery", amount: 200 },
      { id: "m1", kind: "subcontractorMinus", description: "Damaged box", amount: 300, sourceId: "d1" },
      { id: "p1", kind: "subcontractorPlus", description: "Waiting time", amount: 150 },
    ];

    const res = await PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          status: "active",
          // Stale summed fields must be ignored in favour of the lines.
          rabatt: "1",
          subcontractorMinus: "1",
          adjustmentLines,
          priceExVat: 1000,
          priceSubcontractor: 500,
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.orderUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          rabatt: "700",
          leggTil: null,
          subcontractorMinus: "300",
          subcontractorPlus: "150",
          pricingSnapshot: expect.objectContaining({ adjustmentLines }),
        }),
      }),
    );
  });

  it("DELETE returns 404 when no order row is removed", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({
      userId: "user-1",
      activeCompanyId: "company-1",
    });
    mocks.membershipFindFirstMock.mockResolvedValue({ role: "OWNER" });
    mocks.orderDeleteManyMock.mockResolvedValue({ count: 0 });
    mocks.orderFindFirstMock.mockResolvedValue(null);

    const res = await DELETE(
      new Request("http://localhost/api/orders/order-1"),
      {
        params: Promise.resolve({ orderId: "order-1" }),
      },
    );

    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({
      ok: false,
      reason: "ORDER_NOT_FOUND",
    });
  });

  it("DELETE never deletes a homepage order — it's an accounting record; cancel or decline it instead", async () => {
    mocks.getAuthenticatedSessionMock.mockResolvedValue({ userId: "user-1", activeCompanyId: "company-1" });
    mocks.membershipFindFirstMock.mockResolvedValue({ role: "OWNER" });
    mocks.orderDeleteManyMock.mockResolvedValue({ count: 0 });
    mocks.orderFindFirstMock.mockResolvedValue({ isWebsiteOrder: true });

    const res = await DELETE(new Request("http://localhost/api/orders/order-1"), { params: Promise.resolve({ orderId: "order-1" }) });

    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toEqual({ ok: false, reason: "WEBSITE_ORDER_NOT_DELETABLE" });
    expect(mocks.orderDeleteManyMock).toHaveBeenCalledWith({
      where: { id: "order-1", companyId: "company-1", isWebsiteOrder: false },
    });
  });

  describe("PATCH statusChangedAt", () => {
    function setupExistingOrder(status: string) {
      mocks.getAuthenticatedSessionMock.mockResolvedValue({
        userId: "user-1",
        activeCompanyId: "company-1",
      });
      mocks.membershipFindFirstMock.mockResolvedValue({
        id: "membership-1",
        role: "ADMIN",
        priceListId: "price-list-1",
        user: { username: "admin", email: "admin@example.com" },
        permissions: [{ permission: "BOOKING_CREATE" }],
      });
      mocks.orderFindFirstMock.mockResolvedValue({
        id: "order-1",
        companyId: "company-1",
        displayId: 22593,
        orderNumber: "11191323551",
        productCardsSnapshot: [],
        priceListId: "price-list-1",
        customerMembershipId: "membership-2",
        customerLabel: "POWER Slependen",
        createdAt: new Date("2026-04-01T00:00:00.000Z"),
        status,
        statusNotes: "",
        statusChangedAt: null,
        deliveryDate: "2026-05-01",
        timeWindow: "",
        expressDelivery: false,
        contactCustomerForCustomTimeWindow: false,
        customTimeContactNote: null,
        pickupAddress: "Old pickup",
        extraPickupAddress: [],
        deliveryAddress: "Old delivery",
        returnAddress: "",
        gsmLastTaskState: null,
      });
    }

    async function patchStatus(status: string) {
      return PATCH(
        new Request("http://localhost/api/orders/order-1", {
          method: "PATCH",
          body: JSON.stringify({ status, productCards: [{ cardId: 1, productId: "product-1" }] }),
        }),
        { params: Promise.resolve({ orderId: "order-1" }) },
      );
    }

    it("stamps statusChangedAt when the status changes", async () => {
      setupExistingOrder("confirmed");

      const res = await patchStatus("completed");

      expect(res.status).toBe(200);
      const data = mocks.orderUpdateMock.mock.calls[0][0].data;
      expect(data.statusChangedAt).toBeInstanceOf(Date);
    });

    it("fills in the cancelled-order partner when cancelling an order without one", async () => {
      setupExistingOrder("approved");
      mocks.cancelledOrderPartnerDataMock.mockResolvedValue({
        subcontractorMembershipId: "membership-cancelled",
        subcontractor: "Kansellert",
      });

      const res = await patchStatus("cancelled");

      expect(res.status).toBe(200);
      expect(mocks.cancelledOrderPartnerDataMock).toHaveBeenCalledWith(expect.anything(), {
        companyId: "company-1",
        displayId: 22593,
        previousStatus: "approved",
        nextStatus: "cancelled",
        partner: { subcontractorMembershipId: null, subcontractor: null },
      });
      const data = mocks.orderUpdateMock.mock.calls[0][0].data;
      expect(data.subcontractorMembershipId).toBe("membership-cancelled");
      expect(data.subcontractor).toBe("Kansellert");
      expect(mocks.buildOrderEventSnapshotMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ subcontractor: "Kansellert" }),
      );
    });

    it("leaves statusChangedAt alone when the status is unchanged (incl. legacy alias)", async () => {
      setupExistingOrder("ferdig");

      const res = await patchStatus("completed");

      expect(res.status).toBe(200);
      const data = mocks.orderUpdateMock.mock.calls[0][0].data;
      expect(data.statusChangedAt).toBeUndefined();
    });
  });
});

describe("PATCH /api/orders/[orderId] — white-goods website orders", () => {
  function patchRequest() {
    return PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({
          productCards: [{ cardId: 1, productId: "product-1" }],
          status: "processing",
          priceExVat: 1019,
        }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canEditOrdersMock.mockReturnValue(true);
    mocks.getAuthenticatedSessionMock.mockResolvedValue({ userId: "user-1", activeCompanyId: "company-1" });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.getBookingCatalogMock.mockResolvedValue({ products: [], specialOptions: [] });
    mocks.getWebsiteOrderCatalogMock.mockResolvedValue({
      priceListId: "website-list-1",
      priceListIds: ["website-list-1", "website-list-2"],
      products: [],
      specialOptions: [],
    });
    mocks.buildOrderSummariesMock.mockReturnValue({});
    mocks.buildOrderEventSnapshotMock.mockImplementation((value) => value);
    mocks.diffOrderEventSnapshotsMock.mockReturnValue([]);
    mocks.buildOrderItemsFromCardsMock.mockReturnValue([]);
    mocks.orderUpdateMock.mockResolvedValue({ id: "order-1" });
    mocks.orderNotificationFindFirstMock.mockResolvedValue(null);
    mocks.orderNotificationFindManyMock.mockResolvedValue([]);
    mocks.cancelledOrderPartnerDataMock.mockResolvedValue({});
  });

  it("re-prices a white-goods website order from the merged website catalog, not its single price list", async () => {
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      priceListId: "website-list-1",
      isWebsiteOrder: true,
      websiteOrderKind: "WHITE_GOODS",
      createdAt: new Date("2026-10-01T00:00:00.000Z"),
    });

    await patchRequest();

    expect(mocks.getWebsiteOrderCatalogMock).toHaveBeenCalledTimes(1);
    expect(mocks.getBookingCatalogMock).not.toHaveBeenCalled();
  });

  it("keeps pricing every other order from its own price list", async () => {
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      priceListId: "price-list-1",
      isWebsiteOrder: true,
      websiteOrderKind: null,
      createdAt: new Date("2026-10-01T00:00:00.000Z"),
    });

    await patchRequest();

    expect(mocks.getBookingCatalogMock).toHaveBeenCalledWith("price-list-1");
    expect(mocks.getWebsiteOrderCatalogMock).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/orders/[orderId] — website order statuses", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canEditOrdersMock.mockReturnValue(true);
    mocks.getAuthenticatedSessionMock.mockResolvedValue({ userId: "user-1", activeCompanyId: "company-1" });
    mocks.membershipFindFirstMock.mockResolvedValue({
      id: "membership-1",
      role: "ADMIN",
      user: { username: "admin", email: "admin@example.com" },
      permissions: [{ permission: "BOOKING_CREATE" }],
    });
    mocks.getBookingCatalogMock.mockResolvedValue({ products: [], specialOptions: [] });
    mocks.buildOrderSummariesMock.mockReturnValue({});
    mocks.buildOrderEventSnapshotMock.mockImplementation((value) => value);
    mocks.diffOrderEventSnapshotsMock.mockReturnValue([]);
    mocks.buildOrderItemsFromCardsMock.mockReturnValue([]);
    mocks.orderUpdateMock.mockResolvedValue({ id: "order-1" });
    mocks.orderNotificationFindFirstMock.mockResolvedValue(null);
    mocks.orderNotificationFindManyMock.mockResolvedValue([]);
    mocks.cancelledOrderPartnerDataMock.mockResolvedValue({});
  });

  function websiteOrder(status: string) {
    mocks.orderFindFirstMock.mockResolvedValue({
      id: "order-1",
      displayId: 20001,
      priceListId: "price-list-1",
      isWebsiteOrder: true,
      websiteOrderKind: null,
      status,
      createdAt: new Date("2026-10-01T00:00:00.000Z"),
    });
  }

  function patchStatus(status: string) {
    return PATCH(
      new Request("http://localhost/api/orders/order-1", {
        method: "PATCH",
        body: JSON.stringify({ status, productCards: [{ cardId: 1, productId: "product-1" }] }),
      }),
      { params: Promise.resolve({ orderId: "order-1" }) },
    );
  }

  it("refuses moving a website order into a B2B-only status", async () => {
    websiteOrder("confirmed");

    const res = await patchStatus("invoiced");

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ ok: false, reason: "WEBSITE_ORDER_STATUS_NOT_ALLOWED" });
    expect(mocks.orderUpdateMock).not.toHaveBeenCalled();
  });

  it("still saves a legacy approved website order whose status isn't changing", async () => {
    websiteOrder("approved");

    const res = await patchStatus("approved");

    expect(res.status).toBe(200);
  });

  it("allows moving a website order into a website status", async () => {
    websiteOrder("confirmed");

    const res = await patchStatus("completed");

    expect(res.status).toBe(200);
  });
});
