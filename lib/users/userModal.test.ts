import { describe, expect, it } from "vitest";

import { ALL_MODULES } from "./appAccessDefaults";
import { applyAppAccessChange, applyRoleChange, buildInitialForm, formSourceOf, hasBookingStoreOptions, type UserModalProps } from "./userModal";

const source = (appAccess: { module: string; enabled: boolean; level: "VIEWER" | "ADMIN" }[]) =>
  ({ initialValueRole: "ADMIN", initialValueActive: true, initialValueAppAccess: appAccess }) as Parameters<typeof buildInitialForm>[0];

describe("buildInitialForm app access", () => {
  it("lists every module, adding ones the user has no saved row for (newer modules, e.g. Accounting) as off", () => {
    const saved = ALL_MODULES.filter((m) => m !== "ACCOUNTING").map((module) => ({ module, enabled: true, level: "ADMIN" as const }));

    const form = buildInitialForm(source(saved));

    expect(form.appAccess.map((r) => r.module)).toEqual(ALL_MODULES);
    expect(form.appAccess.find((r) => r.module === "ACCOUNTING")).toEqual({ module: "ACCOUNTING", enabled: false, level: "ADMIN" });
    expect(form.appAccess.filter((r) => r.module !== "ACCOUNTING").every((r) => r.enabled)).toBe(true);
  });

  it("keeps a saved Accounting grant", () => {
    const form = buildInitialForm(source([{ module: "ACCOUNTING", enabled: true, level: "ADMIN" }]));
    expect(form.appAccess.find((r) => r.module === "ACCOUNTING")?.enabled).toBe(true);
    expect(form.appAccess).toHaveLength(ALL_MODULES.length);
  });
});

describe("formSourceOf", () => {
  it("carries the saved dashboard and accounting sections into the form (the modal used to drop them)", () => {
    const props = {
      isOpen: true,
      initialValueRole: "USER",
      initialValueActive: true,
      initialValueDashboardSections: [{ section: "GDPR", enabled: false }],
      initialValueAccountingSections: [{ section: "FINANCE", enabled: false }],
    } as unknown as UserModalProps;

    const form = buildInitialForm(formSourceOf(props));

    expect(form.dashboardSections.find((r) => r.section === "GDPR")?.enabled).toBe(false);
    expect(form.accountingSections.find((r) => r.section === "FINANCE")?.enabled).toBe(false);
  });
});

describe("buildInitialForm dashboard sections", () => {
  it("lists every section, a section without a saved row as on (so saving sends the full set)", () => {
    const form = buildInitialForm({
      initialValueRole: "USER",
      initialValueActive: true,
      initialValueDashboardSections: [{ section: "GDPR", enabled: false }],
    } as Parameters<typeof buildInitialForm>[0]);

    expect(form.dashboardSections).toEqual([
      { section: "BOOKING_OVERVIEW", enabled: true },
      { section: "PEOPLE_ONLINE", enabled: true },
      { section: "REVIEWS", enabled: true },
      { section: "GDPR", enabled: false },
      { section: "QUICK_TASKS", enabled: true },
      { section: "CONVERSATIONS", enabled: true },
    ]);
  });
});

describe("Conversations switch follows Booking", () => {
  const form = () =>
    buildInitialForm({
      initialValueRole: "ADMIN",
      initialValueActive: true,
      initialValueAppAccess: [{ module: "BOOKING", enabled: true, level: "ADMIN" }],
    } as Parameters<typeof buildInitialForm>[0]);
  const conversations = (f: ReturnType<typeof form>) => f.dashboardSections.find((r) => r.section === "CONVERSATIONS")?.enabled;

  it("turns Conversations off when Booking is disabled, and leaves it off when Booking comes back", () => {
    const off = applyAppAccessChange(form(), "BOOKING", { enabled: false });
    expect(off.appAccess.find((r) => r.module === "BOOKING")?.enabled).toBe(false);
    expect(conversations(off)).toBe(false);

    const backOn = applyAppAccessChange(off, "BOOKING", { enabled: true });
    expect(conversations(backOn)).toBe(false);
  });

  it("leaves Conversations alone for other modules and for a Booking level change", () => {
    expect(conversations(applyAppAccessChange(form(), "ARCHIVE", { enabled: false }))).toBe(true);
    expect(conversations(applyAppAccessChange(form(), "BOOKING", { level: "VIEWER" }))).toBe(true);
  });

  it("turns Conversations off when the role becomes User", () => {
    const user = applyRoleChange(form(), "USER", { isCreateMode: false });
    expect(user.role).toBe("USER");
    expect(conversations(user)).toBe(false);
    expect(conversations(applyRoleChange(form(), "OWNER", { isCreateMode: false }))).toBe(true);
  });
});

describe("owners: everything on, nothing to switch", () => {
  it("an owner's form starts with every app, dashboard and accounting section on, whatever was saved", () => {
    const form = buildInitialForm({
      initialValueRole: "OWNER",
      initialValueActive: true,
      initialValueAppAccess: [{ module: "ARCHIVE", enabled: false, level: "VIEWER" }],
      initialValueDashboardSections: [{ section: "GDPR", enabled: false }],
      initialValueAccountingSections: [{ section: "FINANCE", enabled: false }],
    } as Parameters<typeof buildInitialForm>[0]);

    expect(form.appAccess.every((row) => row.enabled && row.level === "ADMIN")).toBe(true);
    expect(form.dashboardSections.every((row) => row.enabled)).toBe(true);
    expect(form.accountingSections.every((row) => row.enabled)).toBe(true);
  });

  it("switching an existing person's role to Owner turns everything on", () => {
    const user = buildInitialForm({
      initialValueRole: "USER",
      initialValueActive: true,
      initialValueAppAccess: [{ module: "BOOKING", enabled: true, level: "VIEWER" }],
      initialValueDashboardSections: [{ section: "GDPR", enabled: false }],
    } as Parameters<typeof buildInitialForm>[0]);

    const owner = applyRoleChange(user, "OWNER", { isCreateMode: false });

    expect(owner.appAccess.every((row) => row.enabled && row.level === "ADMIN")).toBe(true);
    expect(owner.dashboardSections.every((row) => row.enabled)).toBe(true);
    expect(owner.accountingSections.every((row) => row.enabled)).toBe(true);
  });
});

describe("Booking options per role", () => {
  it("only a plain user is a store with a level, price lists and included km", () => {
    expect(hasBookingStoreOptions("USER")).toBe(true);
  });

  it("owners and admins book on every price list, so they get no Booking options", () => {
    expect(hasBookingStoreOptions("ADMIN")).toBe(false);
    expect(hasBookingStoreOptions("OWNER")).toBe(false);
  });
});
