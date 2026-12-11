import type { AccountingPerson, AccountingPersonInput } from "@/lib/integrations/accounting/peopleClient";

// Pure rules for the Person card (PersonCard.tsx): which of a person's details show, their labels and values, and what
// a save sends. Fields that don't apply to the person (partner fields on an employee, an unset paid-through or last
// working day) aren't shown at all.

export type PersonCardFieldKey =
  | "name"
  | "type"
  | "email"
  | "phone"
  | "nationalId"
  | "orgNumber"
  | "invoiceEmail"
  | "paidThrough"
  | "status"
  | "lastWorkingDay";
export type EditableKey = "name" | "email" | "phone" | "nationalId" | "orgNumber" | "invoiceEmail";
export type PersonCardField = { key: PersonCardFieldKey; label: string; value: string; editable: boolean };
export type PersonDraft = Record<EditableKey, string>;

/** "2026-11-30" → "30/11/2026". */
function day(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function personCardFields(person: AccountingPerson, locale: string): PersonCardField[] {
  const nb = locale === "nb";
  const partner = person.type === "PARTNER_COMPANY";
  const field = (key: PersonCardFieldKey, en: string, no: string, value: string | null, editable: boolean): PersonCardField => ({
    key,
    label: nb ? no : en,
    value: value ?? "",
    editable,
  });

  const status = !person.active
    ? nb
      ? "Sluttet"
      : "Stopped working"
    : person.availability === "NOT_AVAILABLE"
      ? `${nb ? "Ikke tilgjengelig" : "Not available"}, ${person.unavailableFrom ? day(person.unavailableFrom) : nb ? "Ingen start" : "No start"} – ${
          person.unavailableTo ? day(person.unavailableTo) : nb ? "Ingen slutt" : "No end"
        }`
      : person.availability === "AVAILABLE"
        ? nb
          ? "Tilgjengelig"
          : "Available"
        : nb
          ? "Aktiv"
          : "Active";

  return [
    field("name", "Name", "Navn", person.name, true),
    field("type", "Type", "Type", partner ? (nb ? "Partnerfirma" : "Partner company") : nb ? "Ansatt" : "Employee", false),
    field("email", "Email", "E-post", person.email, true),
    field("phone", "Phone", "Telefon", person.phone, true),
    ...(partner
      ? [field("orgNumber", "Org number", "Org.nr.", person.orgNumber, true), field("invoiceEmail", "Invoice email", "Faktura-e-post", person.invoiceEmail, true)]
      : [field("nationalId", "Fødselsnummer", "Fødselsnummer", person.nationalId, true)]),
    ...(person.paidThroughName ? [field("paidThrough", "Paid through", "Betales via", person.paidThroughName, false)] : []),
    field("status", "Status", "Status", status, false),
    ...(person.lastWorkingDay ? [field("lastWorkingDay", "Last working day", "Siste arbeidsdag", day(person.lastWorkingDay), false)] : []),
  ];
}

const EDITABLE: EditableKey[] = ["name", "email", "phone", "nationalId", "orgNumber", "invoiceEmail"];

/** The draft to start editing from. */
export function draftOf(person: AccountingPerson): PersonDraft {
  return Object.fromEntries(EDITABLE.map((k) => [k, person[k] ?? ""])) as PersonDraft;
}

/**
 * What a save sends: the fields that differ from the person, trimmed, "" as null. The fødselsnummer only once it was
 * shown in full (a masked one can't be edited).
 */
export function changedDetails(person: AccountingPerson, draft: PersonDraft, opts: { nationalIdShown: boolean }): AccountingPersonInput {
  const change: AccountingPersonInput = {};
  for (const key of EDITABLE) {
    if (key === "nationalId" && !opts.nationalIdShown) continue;
    const next = draft[key].trim() || null;
    if (next === (person[key] ?? null)) continue;
    // A name can't be cleared: an emptied name field just isn't sent.
    if (key === "name") {
      if (next) change.name = next;
    } else {
      change[key] = next;
    }
  }
  return change;
}
