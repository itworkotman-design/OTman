import { afterEach, describe, expect, it, vi } from "vitest";

import { activityLine, logActivity } from "./activityLog";

const who = { email: "ola@otman.no", activeCompanySlug: "otman" };

describe("activityLine", () => {
  it("names who changed something, in which company, and where", () => {
    expect(activityLine("PATCH", "https://otman.no/api/orders/abc/status?x=1", who)).toBe(
      "[activity] user=ola@otman.no company=otman PATCH /api/orders/abc/status",
    );
  });

  it("leaves out the query string (it can hold tokens or customer details)", () => {
    expect(activityLine("POST", "https://otman.no/api/x?token=secret", who)).not.toContain("secret");
  });

  it("marks a session without a chosen company", () => {
    expect(activityLine("DELETE", "https://otman.no/api/x", { ...who, activeCompanySlug: null })).toBe(
      "[activity] user=ola@otman.no company=- DELETE /api/x",
    );
  });

  it.each(["GET", "HEAD", "OPTIONS"])("skips %s: reads and polling would drown the log", (method) => {
    expect(activityLine(method, "https://otman.no/api/x", who)).toBeNull();
  });

  it("skips the session heartbeat: it is a POST but changes nothing", () => {
    expect(activityLine("POST", "https://otman.no/api/auth/heartbeat", who)).toBeNull();
  });
});

describe("logActivity", () => {
  afterEach(() => vi.restoreAllMocks());

  it("writes one line per request, even when a route looks the session up twice", () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const req = new Request("https://otman.no/api/orders", { method: "POST" });

    logActivity(req, who);
    logActivity(req, who);

    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith("[activity] user=ola@otman.no company=otman POST /api/orders");
  });

  it("writes nothing for a read", () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    logActivity(new Request("https://otman.no/api/orders"), who);
    expect(log).not.toHaveBeenCalled();
  });
});
