import { describe, expect, it, vi } from "vitest";

import {
  AccountingPeopleError,
  createAccountingPerson,
  getAccountingPerson,
  listAccountingPeople,
  updateAccountingPerson,
} from "./peopleClient";

const config = { url: "https://accounting.example.no", key: "k".repeat(40) };
const person = {
  id: "p1",
  name: "Ola Nordmann",
  type: "EMPLOYEE",
  email: "ola@example.no",
  phone: null,
  nationalId: "01019010046",
  orgNumber: null,
  employeeNumber: 12,
  active: true,
  lastWorkingDay: null,
  invoiceEmail: null,
  paidThroughName: null,
  availability: null,
  unavailableFrom: null,
  unavailableTo: null,
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("peopleClient", () => {
  it("sends the key and the acting Otman user, and reads one person", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(json({ ok: true, person }));
    await expect(getAccountingPerson("p1", "user-1", { config, fetch })).resolves.toEqual(person);
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe("https://accounting.example.no/api/integrations/otman/people/p1");
    expect(init?.headers).toMatchObject({ Authorization: `Bearer ${config.key}`, "X-Otman-User-Id": "user-1" });
    expect(init?.redirect).toBe("manual");
  });

  it("reads the rest of the personal details, and fills them in as empty from an older accounting app", async () => {
    const more = { invoiceEmail: "faktura@firma.no", paidThroughName: "Arnosan", availability: "NOT_AVAILABLE", unavailableFrom: "2026-12-01", unavailableTo: null };
    const full = vi.fn<typeof globalThis.fetch>().mockResolvedValue(json({ ok: true, person: { ...person, ...more } }));
    await expect(getAccountingPerson("p1", "user-1", { config, fetch: full })).resolves.toEqual({ ...person, ...more });
    const { invoiceEmail, paidThroughName, availability, unavailableFrom, unavailableTo, ...before } = person;
    void [invoiceEmail, paidThroughName, availability, unavailableFrom, unavailableTo];
    const older = vi.fn<typeof globalThis.fetch>().mockResolvedValue(json({ ok: true, person: before }));
    await expect(getAccountingPerson("p1", "user-1", { config, fetch: older })).resolves.toEqual(person);
  });

  it("lists by ids, search and type, and skips the call for no ids", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(json({ ok: true, people: [person] }));
    await expect(listAccountingPeople({ ids: ["p1", "p2"], type: "EMPLOYEE" }, "user-1", { config, fetch })).resolves.toEqual([person]);
    expect(String(fetch.mock.calls[0][0])).toBe("https://accounting.example.no/api/integrations/otman/people?ids=p1%2Cp2&type=EMPLOYEE");
    await expect(listAccountingPeople({ ids: [] }, "user-1", { config, fetch })).resolves.toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("sends creates and changes as JSON", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => json({ ok: true, person }, 201));
    await createAccountingPerson({ name: "Ola Nordmann", type: "EMPLOYEE", nationalId: "01019010046" }, "user-1", { config, fetch });
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "POST", body: JSON.stringify({ name: "Ola Nordmann", type: "EMPLOYEE", nationalId: "01019010046" }) });
    await updateAccountingPerson("p1", { phone: null }, "user-1", { config, fetch });
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: "PATCH", body: JSON.stringify({ phone: null }) });
  });

  it("passes Accounting's refusals on as they are", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(json({ ok: false, reason: "NATIONAL_ID_TAKEN", message: "Kari already has this fødselsnummer" }, 409));
    const error = await updateAccountingPerson("p1", { nationalId: "01019010046" }, "user-1", { config, fetch }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AccountingPeopleError);
    expect(error).toMatchObject({ status: 409, reason: "NATIONAL_ID_TAKEN", message: "Kari already has this fødselsnummer" });
  });

  it("turns setup problems and outages into UNAVAILABLE", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const unauthorized = vi.fn<typeof globalThis.fetch>().mockResolvedValue(json({ ok: false, reason: "UNAUTHORIZED" }, 401));
    await expect(getAccountingPerson("p1", "user-1", { config, fetch: unauthorized })).rejects.toMatchObject({ reason: "UNAVAILABLE" });
    const down = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new TypeError("fetch failed"));
    await expect(getAccountingPerson("p1", "user-1", { config, fetch: down })).rejects.toMatchObject({ reason: "UNAVAILABLE" });
    await expect(getAccountingPerson("p1", "user-1", { config: null })).rejects.toMatchObject({ reason: "UNAVAILABLE" });
  });
});
