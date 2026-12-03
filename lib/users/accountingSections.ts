import type { AccountingSection } from "@prisma/client";

/**
 * The parts of the OtmanAccounting app an owner can switch on or off per person, under the ACCOUNTING module.
 * FINANCE = overview, invoices, payroll, statements, company costs, imports, projects, clients, cars, people and
 * settings; INSURANCE = insurance cases; NOTES = the notes page (notes can still be linked to people, projects etc.
 * without FINANCE). The accounting app enforces them; Otman only sends them in the sign-in ticket.
 */
export const ALL_ACCOUNTING_SECTIONS: AccountingSection[] = ["FINANCE", "INSURANCE", "NOTES"];

export const ACCOUNTING_SECTION_LABELS: Record<AccountingSection, string> = {
  FINANCE: "Finance",
  INSURANCE: "Insurance",
  NOTES: "Notes",
};

export type AccountingSectionRow = { section: AccountingSection; enabled: boolean };

/** The sections a person may open. A section without a saved row is on (people who had Accounting before keep it all). */
export function enabledAccountingSections(rows: { section: AccountingSection | string; enabled: boolean }[]): AccountingSection[] {
  return ALL_ACCOUNTING_SECTIONS.filter((section) => rows.find((r) => r.section === section)?.enabled ?? true);
}

/**
 * The Edit User modal's section switches, as submitted. All-or-nothing like normalizeDashboardSectionsInput: null for
 * anything but the full set. Callers treat an omitted field (undefined) as "no change" before calling this.
 */
export function normalizeAccountingSectionsInput(value: unknown): AccountingSectionRow[] | null {
  if (!Array.isArray(value)) return null;
  const bySection = new Map<AccountingSection, boolean>();
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const section = (entry as { section?: unknown }).section;
    if (!ALL_ACCOUNTING_SECTIONS.includes(section as AccountingSection)) continue;
    bySection.set(section as AccountingSection, Boolean((entry as { enabled?: unknown }).enabled));
  }
  if (bySection.size !== ALL_ACCOUNTING_SECTIONS.length) return null;
  return ALL_ACCOUNTING_SECTIONS.map((section) => ({ section, enabled: bySection.get(section)! }));
}
