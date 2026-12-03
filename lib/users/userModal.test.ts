import { describe, expect, it } from "vitest";

import { ALL_MODULES } from "./appAccessDefaults";
import { buildInitialForm, formSourceOf, type UserModalProps } from "./userModal";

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
    ]);
  });
});
