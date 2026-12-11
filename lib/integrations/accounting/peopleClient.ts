import { z } from "zod";

// Client for OtmanAccounting's people API (OtmanAccounting: app/api/integrations/otman/people). A person's details
// (name, type, fødselsnummer, email, phone, org number) live there; Archive shows and edits them on the person's item
// (ArchivePersonLink). Every call says which Otman user is asking (X-Otman-User-Id), for Accounting's audit log; check
// that user's Archive access to the item before calling.

export type AccountingPeopleConfig = { url: string; key: string };
type Deps = { config?: AccountingPeopleConfig | null; fetch?: typeof globalThis.fetch };

/** A failure to show the user as is. `reason` is Accounting's (e.g. NATIONAL_ID_TAKEN), or UNAVAILABLE. */
export class AccountingPeopleError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
    message: string,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 15_000;

const personSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(["EMPLOYEE", "PARTNER_COMPANY"]),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  nationalId: z.string().nullable(),
  orgNumber: z.string().nullable(),
  employeeNumber: z.number().nullable(),
  active: z.boolean(),
  lastWorkingDay: z.string().nullable(),
  // The rest of Accounting's "Personal details", shown on the Person card. Defaulted so an accounting app deployed
  // before these were added still answers in a shape Otman reads. Only invoiceEmail can be changed from Archive.
  invoiceEmail: z.string().nullish().transform((v) => v ?? null),
  paidThroughName: z.string().nullish().transform((v) => v ?? null),
  availability: z.enum(["AVAILABLE", "NOT_AVAILABLE"]).nullish().transform((v) => v ?? null),
  unavailableFrom: z.string().nullish().transform((v) => v ?? null),
  unavailableTo: z.string().nullish().transform((v) => v ?? null),
});
export type AccountingPerson = z.infer<typeof personSchema>;
const oneAnswer = z.object({ ok: z.literal(true), person: personSchema });
const listAnswer = z.object({ ok: z.literal(true), people: z.array(personSchema) });
const errorAnswer = z.object({ ok: z.literal(false), reason: z.string(), message: z.string().optional() });

/** The details Archive can set. Left out = unchanged; null = cleared. The type is set when creating only. */
export type AccountingPersonInput = {
  name?: string;
  email?: string | null;
  phone?: string | null;
  nationalId?: string | null;
  orgNumber?: string | null;
  /** Partner companies only. */
  invoiceEmail?: string | null;
};

/** From ACCOUNTING_APP_URL and ACCOUNTING_PEOPLE_API_KEY (Accounting's PEOPLE_API_KEY); null when either is missing. */
export function accountingPeopleConfig(): AccountingPeopleConfig | null {
  const url = process.env.ACCOUNTING_APP_URL?.trim();
  const key = process.env.ACCOUNTING_PEOPLE_API_KEY?.trim();
  return url && key ? { url, key } : null;
}

async function send<T>(
  method: "GET" | "POST" | "PATCH",
  path: string,
  answer: z.ZodType<T>,
  actingUserId: string,
  deps: Deps,
  body?: unknown,
): Promise<T> {
  const config = deps.config === undefined ? accountingPeopleConfig() : deps.config;
  if (!config) throw new AccountingPeopleError(503, "UNAVAILABLE", "The accounting connection isn't set up.");
  const url = new URL(path, config.url.endsWith("/") ? config.url : `${config.url}/`);
  let response: Response;
  try {
    response = await (deps.fetch ?? fetch)(url, {
      method,
      headers: {
        Authorization: `Bearer ${config.key}`,
        "X-Otman-User-Id": actingUserId,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      // A redirect to another host drops the Authorization header: stop instead of getting a misleading 401.
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new AccountingPeopleError(503, "UNAVAILABLE", "Couldn't reach the accounting app. Try again in a moment.");
  }
  const json: unknown = await response.json().catch(() => null);
  if (response.ok) {
    const parsed = answer.safeParse(json);
    if (parsed.success) return parsed.data;
    throw new AccountingPeopleError(502, "UNAVAILABLE", "The accounting app gave an answer Otman doesn't understand.");
  }
  const refusal = errorAnswer.safeParse(json);
  if (refusal.success && response.status < 500 && response.status !== 401) {
    throw new AccountingPeopleError(response.status, refusal.data.reason, refusal.data.message ?? refusal.data.reason);
  }
  // 401 / 503 / redirects: a setup problem, not the user's. Logged without the answer (it may hold personal details).
  console.error("Accounting people API failed", { status: response.status, reason: refusal.success ? refusal.data.reason : null });
  throw new AccountingPeopleError(503, "UNAVAILABLE", "The accounting app isn't answering right now. Try again in a moment.");
}

/** People by name: these ids only, a search (name, email or fødselsnummer), and/or one type. */
export async function listAccountingPeople(
  filter: { ids?: string[]; q?: string; type?: AccountingPerson["type"] },
  actingUserId: string,
  deps: Deps = {},
): Promise<AccountingPerson[]> {
  if (filter.ids && filter.ids.length === 0) return [];
  const params = new URLSearchParams();
  if (filter.ids) params.set("ids", filter.ids.join(","));
  if (filter.q) params.set("q", filter.q);
  if (filter.type) params.set("type", filter.type);
  const query = params.toString();
  const answer = await send("GET", `api/integrations/otman/people${query ? `?${query}` : ""}`, listAnswer, actingUserId, deps);
  return answer.people;
}

export async function getAccountingPerson(id: string, actingUserId: string, deps: Deps = {}): Promise<AccountingPerson> {
  return (await send("GET", `api/integrations/otman/people/${encodeURIComponent(id)}`, oneAnswer, actingUserId, deps)).person;
}

export async function createAccountingPerson(
  input: AccountingPersonInput & { name: string; type: AccountingPerson["type"] },
  actingUserId: string,
  deps: Deps = {},
): Promise<AccountingPerson> {
  return (await send("POST", "api/integrations/otman/people", oneAnswer, actingUserId, deps, input)).person;
}

export async function updateAccountingPerson(
  id: string,
  input: AccountingPersonInput,
  actingUserId: string,
  deps: Deps = {},
): Promise<AccountingPerson> {
  return (await send("PATCH", `api/integrations/otman/people/${encodeURIComponent(id)}`, oneAnswer, actingUserId, deps, input)).person;
}
