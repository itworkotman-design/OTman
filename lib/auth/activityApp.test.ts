import { describe, expect, it } from "vitest";

import { activityAppForPath, isActivityApp } from "./activityApp";

describe("activityAppForPath", () => {
  it.each([
    ["/dashboard", "dashboard"],
    ["/dashboard/users", "users"],
    ["/dashboard/users/abc", "users"],
    ["/dashboard/booking", "booking"],
    ["/dashboard/booking/create", "booking"],
    ["/dashboard/website-orders", "booking"],
    ["/dashboard/scheduler-orders", "booking"],
    ["/dashboard/settings", "booking"],
    ["/booking", "booking"],
    ["/booking/create", "booking"],
    ["/dashboard/website", "website"],
    ["/dashboard/editor/home", "website"],
    ["/dashboard/archive", "archive"],
    ["/dashboard/archive/53/1", "archive"],
  ])("puts %s in the %s app (the sidebar's grouping)", (path, app) => {
    expect(activityAppForPath(path)).toBe(app);
  });

  it("doesn't mistake a route that only shares a prefix for another app", () => {
    expect(activityAppForPath("/dashboard/websitex")).toBeNull();
    expect(activityAppForPath("/bookings")).toBeNull();
  });

  it("knows no app for pages outside the dashboard", () => {
    expect(activityAppForPath("/login")).toBeNull();
    expect(activityAppForPath("/no/tjenester")).toBeNull();
  });
});

describe("isActivityApp", () => {
  it("accepts the apps, including accounting (which lives in its own app)", () => {
    for (const app of ["dashboard", "users", "booking", "website", "archive", "accounting"]) {
      expect(isActivityApp(app)).toBe(true);
    }
  });

  it("refuses anything else, so nobody can write their own text into the log", () => {
    expect(isActivityApp("archive\n[activity] user=fake")).toBe(false);
    expect(isActivityApp(42)).toBe(false);
  });
});
