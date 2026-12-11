import { afterEach, describe, expect, it, vi } from "vitest";

import { activityEventLine, activityLine, logActivity, logActivityEvent } from "./activityLog";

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

  it("skips the app-switch report: that route writes its own, clearer line", () => {
    expect(activityLine("POST", "https://otman.no/api/auth/activity", who)).toBeNull();
  });

  it.each(["/api/auth/logout", "/api/auth/logout-all"])("skips %s: the route writes its own LOGOUT line", (path) => {
    expect(activityLine("POST", `https://otman.no${path}`, who)).toBeNull();
  });
});

describe("activityEventLine", () => {
  it("names who did what, in which company", () => {
    expect(activityEventLine(who, "OPEN order #20001")).toBe("[activity] user=ola@otman.no company=otman OPEN order #20001");
  });

  it("marks a person without a chosen company", () => {
    expect(activityEventLine({ ...who, activeCompanySlug: null }, "LOGIN")).toBe("[activity] user=ola@otman.no company=- LOGIN");
  });
});

describe("logActivityEvent", () => {
  afterEach(() => vi.restoreAllMocks());

  it("writes the line to the service log", () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    logActivityEvent(who, "LOGIN");
    expect(log).toHaveBeenCalledWith("[activity] user=ola@otman.no company=otman LOGIN");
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
