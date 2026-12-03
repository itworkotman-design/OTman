import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ attachmentFindFirstMock: vi.fn(), readOrderAttachmentMock: vi.fn() }));

vi.mock("@/lib/db", () => ({ prisma: { orderAttachment: { findFirst: mocks.attachmentFindFirstMock } } }));
vi.mock("@/lib/orders/readOrderAttachment", () => ({ readOrderAttachment: mocks.readOrderAttachmentMock }));

import { GET } from "./route";

const API_KEY = "accounting-key-with-at-least-32-characters";
const COMPANY_ID = "company-fixed";
const saved = { ...process.env };

function get(displayId: string, attachmentId = "a1", key = API_KEY) {
  return GET(
    new Request(`http://localhost/api/integrations/accounting/orders/${displayId}/attachments/${attachmentId}`, {
      headers: { Authorization: `Bearer ${key}`, "X-Otman-Company-Id": COMPANY_ID },
    }),
    { params: Promise.resolve({ displayId, attachmentId }) },
  );
}

const attachment = { filename: "skade bilde.jpg", mimeType: "image/jpeg", storagePath: "s3://bucket/orders/a1.jpg", sourceUrl: null };

describe("GET /api/integrations/accounting/orders/[displayId]/attachments/[attachmentId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ACCOUNTING_API_KEY = API_KEY;
    process.env.OTMAN_API_COMPANY_ID = COMPANY_ID;
  });

  afterAll(() => {
    process.env = { ...saved };
  });

  it("rejects a wrong key", async () => {
    const response = await get("20614", "a1", "wrong-key-wrong-key-wrong-key-wrong-key");
    expect(response.status).toBe(401);
    expect(mocks.attachmentFindFirstMock).not.toHaveBeenCalled();
  });

  it("answers 400 for a bad booking number", async () => {
    const response = await get("abc");
    expect(response.status).toBe(400);
  });

  it("only finds the file on that order in the company", async () => {
    mocks.attachmentFindFirstMock.mockResolvedValue(null);
    const response = await get("20614");
    expect(response.status).toBe(404);
    expect(mocks.attachmentFindFirstMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "a1", order: { companyId: COMPANY_ID, displayId: 20614 } } }),
    );
    expect(mocks.readOrderAttachmentMock).not.toHaveBeenCalled();
  });

  it("sends the file's bytes as a download", async () => {
    mocks.attachmentFindFirstMock.mockResolvedValue(attachment);
    mocks.readOrderAttachmentMock.mockResolvedValue({ bytes: Buffer.from("jpeg-bytes"), contentType: "image/jpeg" });

    const response = await get("20614");

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(response.headers.get("content-disposition")).toBe("attachment; filename*=UTF-8''skade%20bilde.jpg");
    expect(Buffer.from(await response.arrayBuffer()).toString()).toBe("jpeg-bytes");
  });

  it("answers 404 when no copy of the file can be read", async () => {
    mocks.attachmentFindFirstMock.mockResolvedValue(attachment);
    mocks.readOrderAttachmentMock.mockResolvedValue(null);
    const response = await get("20614");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ ok: false, reason: "ATTACHMENT_FILE_NOT_FOUND" });
  });
});
