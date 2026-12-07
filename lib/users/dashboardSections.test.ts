import { describe, expect, it } from "vitest";
import {
  ALL_DASHBOARD_SECTIONS,
  isDashboardSectionAvailable,
  normalizeDashboardSectionsInput,
  sectionsForcedOffWithoutBooking,
  turnOffUnavailableSections,
} from "./dashboardSections";
import { canViewDashboardSection, hasAnyVisibleDashboardSection } from "./access";

const ADMIN_WITH_BOOKING = { role: "ADMIN" as const, bookingEnabled: true };

describe("Conversations dashboard section availability", () => {
  it("is available only with the Booking app enabled, for owners/admins (the ones who answer customers)", () => {
    expect(isDashboardSectionAvailable("CONVERSATIONS", ADMIN_WITH_BOOKING)).toBe(true);
    expect(isDashboardSectionAvailable("CONVERSATIONS", { role: "OWNER", bookingEnabled: true })).toBe(true);
    expect(isDashboardSectionAvailable("CONVERSATIONS", { role: "ADMIN", bookingEnabled: false })).toBe(false);
    expect(isDashboardSectionAvailable("CONVERSATIONS", { role: "USER", bookingEnabled: true })).toBe(false);
  });

  it("leaves the other sections always available", () => {
    for (const section of ALL_DASHBOARD_SECTIONS.filter((s) => s !== "CONVERSATIONS")) {
      expect(isDashboardSectionAvailable(section, { role: "USER", bookingEnabled: false })).toBe(true);
    }
  });

  it("turnOffUnavailableSections switches off only sections that can't be on", () => {
    const rows = ALL_DASHBOARD_SECTIONS.map((section) => ({ section, enabled: true }));

    expect(turnOffUnavailableSections(rows, ADMIN_WITH_BOOKING)).toEqual(rows);
    expect(turnOffUnavailableSections(rows, { role: "ADMIN", bookingEnabled: false })).toEqual(
      rows.map((row) => (row.section === "CONVERSATIONS" ? { ...row, enabled: false } : row)),
    );
  });

  it("sectionsForcedOffWithoutBooking lists the Booking-dependent sections only when Booking is off", () => {
    expect(sectionsForcedOffWithoutBooking(true)).toEqual([]);
    expect(sectionsForcedOffWithoutBooking(false)).toEqual([{ section: "CONVERSATIONS", enabled: false }]);
  });

  it("is part of the full set the Edit user form submits", () => {
    const rows = ALL_DASHBOARD_SECTIONS.map((section) => ({ section, enabled: true }));
    expect(normalizeDashboardSectionsInput(rows)?.map((r) => r.section)).toContain("CONVERSATIONS");
    expect(normalizeDashboardSectionsInput(rows.filter((r) => r.section !== "CONVERSATIONS"))).toBeNull();
  });
});

describe("canViewDashboardSection(CONVERSATIONS)", () => {
  const dashboard = { module: "DASHBOARD" as const, enabled: true, level: "ADMIN" as const };
  const booking = { module: "BOOKING" as const, enabled: true, level: "ADMIN" as const };

  it("needs Dashboard, Booking, an owner/admin role and the switch not turned off", () => {
    expect(canViewDashboardSection({ role: "ADMIN", appAccess: [dashboard, booking], dashboardSections: [] }, "CONVERSATIONS")).toBe(true);
    expect(
      canViewDashboardSection(
        { role: "ADMIN", appAccess: [dashboard, booking], dashboardSections: [{ section: "CONVERSATIONS", enabled: false }] },
        "CONVERSATIONS",
      ),
    ).toBe(false);
    expect(
      canViewDashboardSection(
        { role: "ADMIN", appAccess: [dashboard, { ...booking, enabled: false }], dashboardSections: [] },
        "CONVERSATIONS",
      ),
    ).toBe(false);
    expect(canViewDashboardSection({ role: "USER", appAccess: [dashboard, booking], dashboardSections: [] }, "CONVERSATIONS")).toBe(false);
  });

  it("doesn't count as a visible Home section for a store user whose other sections are all off", () => {
    const allOff = ALL_DASHBOARD_SECTIONS.map((section) => ({ section, enabled: section === "CONVERSATIONS" }));
    expect(hasAnyVisibleDashboardSection({ role: "USER", appAccess: [dashboard, booking], dashboardSections: allOff })).toBe(false);
  });
});

describe("owners see every dashboard section", () => {
  it("even with a stale switched-off row or missing app rows", () => {
    for (const section of ALL_DASHBOARD_SECTIONS) {
      expect(
        canViewDashboardSection({ role: "OWNER", appAccess: [], dashboardSections: [{ section, enabled: false }] }, section),
      ).toBe(true);
    }
  });
});
