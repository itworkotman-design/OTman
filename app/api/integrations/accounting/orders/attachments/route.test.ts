import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ orderFindManyMock: vi.fn() }));

vi.mock("@/lib/db", () => ({ prisma: { order: { findMany: mocks.orderFindManyMock } } }));

import { GET } from "./route";

const API_KEY = "accounting-key-with-at-least-32-characters";
const COMPANY_ID = "company-fixed";
const saved = { ...process.env };

function get(bookings: string | null, key = API_KEY) {
  const query = bookings === null ? "" : `?bookings=${encodeURIComponent(bookings)}`;
  return GET(
    new Request(`http://localhost/api/integrations/accounting/orders/attachments${query}`, {
      headers: { Authorization: `Bearer ${key}`, "X-Otman-Company-Id": COMPANY_ID },
    }),
  );
}

describe("GET /api/integrations/accounting/orders/attachments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ACCOUNTING_API_KEY = API_KEY;
    process.env.OTMAN_API_COMPANY_ID = COMPANY_ID;
  });

  afterAll(() => {
    process.env = { ...saved };
  });

  it("rejects a wrong key", async () => {
    const response = await get("20614", "wrong-key-wrong-key-wrong-key-wrong-key");
    expect(response.status).toBe(401);
    expect(mocks.orderFindManyMock).not.toHaveBeenCalled();
  });

  it.each([null, "", "abc", "20614,x", "0", "1.5", Array.from({ length: 101 }, (_, i) => i + 1).join(",")])(
    "answers 400 for bookings %s",
    async (bookings) => {
      const response = await get(bookings);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ ok: false, reason: "INVALID_BOOKING_NUMBERS" });
    },
  );

  it("lists each order's files in the company, without storage paths", async () => {
    mocks.orderFindManyMock.mockResolvedValue([
      {
        displayId: 20614,
        orderAttachments: [
          { id: "a1", filename: "skade.jpg", mimeType: "image/jpeg", sizeBytes: 1200, category: "ATTACHMENT", createdAt: new Date("2026-11-02T10:00:00.000Z") },
        ],
      },
      { displayId: 20615, orderAttachments: [] },
    ]);

    const response = await get("20614, 20615,20614");

    expect(response.status).toBe(200);
    expect(mocks.orderFindManyMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { companyId: COMPANY_ID, displayId: { in: [20614, 20615] } } }),
    );
    expect(await response.json()).toEqual({
      ok: true,
      orders: [
        {
          bookingNumber: "20614",
          attachments: [{ id: "a1", filename: "skade.jpg", mimeType: "image/jpeg", sizeBytes: 1200, category: "ATTACHMENT", createdAt: "2026-11-02T10:00:00.000Z" }],
        },
        { bookingNumber: "20615", attachments: [] },
      ],
    });
  });

  it("answers 503 when the database fails", async () => {
    mocks.orderFindManyMock.mockRejectedValue(new Error("down"));
    const response = await get("20614");
    expect(response.status).toBe(503);
  });
});
