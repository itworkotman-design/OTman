# Accounting people client

Source: `lib/integrations/accounting/peopleClient.ts`

Archive's side of the people link with OtmanAccounting. A person's details (name, type, fødselsnummer, email, phone, org number) are kept in the accounting app; their one Archive item (`ArchivePersonLink` in `prisma/schema.prisma`) shows them above the person's files and edits them there. This client calls the accounting app's `/api/integrations/otman/people` with `ACCOUNTING_PEOPLE_API_KEY` (the accounting app's `PEOPLE_API_KEY`) at `ACCOUNTING_APP_URL`, and sends the acting Otman user in `X-Otman-User-Id` for the accounting app's audit log. Check that user's Archive access to the item before calling.

- A person also carries `invoiceEmail`, `paidThroughName`, `availability`, `unavailableFrom`, `unavailableTo` (null when an older accounting app leaves them out), shown on the Person card (`archive-person-card.md`).
- `accountingPeopleConfig()` — `{ url, key }` from the environment, or null when either is missing.
- `listAccountingPeople(filter, actingUserId, deps?)` — people by name; `filter.ids` (only these; an empty list makes no call), `filter.q` (name, email or fødselsnummer), `filter.type`.
- `getAccountingPerson(id, actingUserId, deps?)` — one person.
- `createAccountingPerson(input, actingUserId, deps?)` — a new person with `name` and `type`, plus any of email, phone, nationalId, orgNumber.
- `updateAccountingPerson(id, input, actingUserId, deps?)` — changes the details given (name, email, phone, nationalId, orgNumber, invoiceEmail); null clears one. The type can't be changed from here.
- `AccountingPeopleError` — `status`, `reason` and a message to show. The accounting app's refusals pass through as they are (`INVALID_NATIONAL_ID`, `NATIONAL_ID_TAKEN`, `PERSON_NOT_FOUND`, `INVALID_INPUT`); a missing setup, a wrong key, a redirect or an outage is `UNAVAILABLE`. Failures are logged without the answer body (it may hold personal details).

Key (once; the same value goes to the accounting app as `PEOPLE_API_KEY`):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```
