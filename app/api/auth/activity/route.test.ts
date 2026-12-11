import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getSessionMock: vi.fn() }));

vi.mock("@/lib/auth/session", () => ({ getAuthenticatedSession: mocks.getSessionMock }));

import { POST } from "./route";

const post = (body: unknown) =>
  POST(new Request("https://otman.no/api/auth/activity", { method: "POST", body: JSON.stringify(body) }));

describe("POST /api/auth/activity", () => {
  let log: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    log = vi.spyOn(console, "info").mockImplementation(() => {});
    mocks.getSessionMock.mockResolvedValue({ userId: "user-1", email: "ola@otman.no", activeCompanySlug: "otman" });
  });

  afterEach(() => vi.restoreAllMocks());

  it("logs the app the person opened", async () => {
    const res = await post({ app: "archive" });
    expect(res.status).toBe(200);
    expect(log).toHaveBeenCalledWith("[activity] user=ola@otman.no company=otman OPEN app archive");
  });

  it("refuses an app it doesn't know, and logs nothing", async () => {
    const res = await post({ app: "archive\n[activity] user=someone-else" });
    expect(res.status).toBe(400);
    expect(log).not.toHaveBeenCalled();
  });

  it("refuses someone not logged in", async () => {
    mocks.getSessionMock.mockResolvedValue(null);
    const res = await post({ app: "archive" });
    expect(res.status).toBe(401);
    expect(log).not.toHaveBeenCalled();
  });
});
