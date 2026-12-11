import { describe, expect, it } from "vitest";

import { changedDetails, personCardFields } from "./personCardFields";

const employee = {
  id: "p1",
  name: "Arnis Pleskovskis",
  type: "EMPLOYEE" as const,
  email: "a@example.no",
  phone: null,
  nationalId: "050193 *****",
  orgNumber: null,
  employeeNumber: 13,
  active: true,
  lastWorkingDay: null,
  invoiceEmail: null,
  paidThroughName: null,
  availability: "AVAILABLE" as const,
  unavailableFrom: null,
  unavailableTo: null,
};

const keys = (fields: { key: string }[]) => fields.map((f) => f.key);

describe("personCardFields", () => {
  it("shows an employee's details, without the partner fields", () => {
    const fields = personCardFields(employee, "en");
    expect(keys(fields)).toEqual(["name", "type", "email", "phone", "nationalId", "status"]);
    expect(fields.find((f) => f.key === "type")).toMatchObject({ label: "Type", value: "Employee", editable: false });
    expect(fields.find((f) => f.key === "status")).toMatchObject({ value: "Available", editable: false });
    expect(fields.find((f) => f.key === "email")).toMatchObject({ value: "a@example.no", editable: true });
  });

  it("shows a partner's org number and invoice email, and paid through / last working day when set", () => {
    const partner = { ...employee, type: "PARTNER_COMPANY" as const, nationalId: null, orgNumber: "912345678", invoiceEmail: "f@firma.no" };
    expect(keys(personCardFields(partner, "en"))).toEqual(["name", "type", "email", "phone", "orgNumber", "invoiceEmail", "status"]);
    const leaver = { ...employee, active: false, lastWorkingDay: "2026-11-30", paidThroughName: "Arnosan" };
    const fields = personCardFields(leaver, "nb");
    expect(keys(fields)).toEqual(["name", "type", "email", "phone", "nationalId", "paidThrough", "status", "lastWorkingDay"]);
    expect(fields.find((f) => f.key === "status")?.value).toBe("Sluttet");
    expect(fields.find((f) => f.key === "lastWorkingDay")).toMatchObject({ label: "Siste arbeidsdag", value: "30/11/2026" });
  });

  it("gives the not-available period", () => {
    const away = { ...employee, availability: "NOT_AVAILABLE" as const, unavailableFrom: "2026-12-01", unavailableTo: null };
    expect(personCardFields(away, "en").find((f) => f.key === "status")?.value).toBe("Not available, 01/12/2026 – No end");
  });
});

describe("changedDetails", () => {
  it("sends only what changed, trimmed, with empty as cleared", () => {
    const draft = { name: " Arnis Pleskovskis ", email: "", phone: "+47 400 00 000", nationalId: "050193 *****", orgNumber: "", invoiceEmail: "" };
    expect(changedDetails(employee, draft, { nationalIdShown: false })).toEqual({ email: null, phone: "+47 400 00 000" });
  });

  it("sends the fødselsnummer only once it was shown in full", () => {
    const draft = { name: "Arnis Pleskovskis", email: "a@example.no", phone: "", nationalId: "05019312345", orgNumber: "", invoiceEmail: "" };
    expect(changedDetails(employee, draft, { nationalIdShown: false })).toEqual({});
    const shown = { ...employee, nationalId: "05019300000" };
    expect(changedDetails(shown, draft, { nationalIdShown: true })).toEqual({ nationalId: "05019312345" });
  });
});
