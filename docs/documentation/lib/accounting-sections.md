# Accounting sections

Source: `lib/users/accountingSections.ts`

Controls which parts of the OtmanAccounting app a person can open. These switches sit under the `ACCOUNTING` module and are stored in `MembershipAccountingSection` (one row per membership and section). An Owner sets them in Users → Edit user → Access → Accounting → Sections.

- `FINANCE`: overview, invoices, payroll, statements, company costs, imports, projects, clients, cars, people, settings.
- `INSURANCE`: insurance cases (view, create, edit).
- `NOTES`: the notes page (all notes; create, Add/Deduct, approve). Without `FINANCE`, notes can still be linked to people, projects, clients and cars, which are shown by name only.

A section with no saved row is on, so everyone who had Accounting before these switches came in keeps the whole app.

- `ALL_ACCOUNTING_SECTIONS`, `ACCOUNTING_SECTION_LABELS`.
- `enabledAccountingSections(rows)`: the sections that are on, in a fixed order. It is put in the sign-in ticket (`sections` claim, see accounting-sso-ticket.md). `/api/integrations/accounting/sso` refuses someone with none.
- `normalizeAccountingSectionsInput(value)`: checks the modal's submitted switches; all-or-nothing, otherwise `null`. Accepted by `PATCH /api/auth/memberships/[id]/app-access` and by user create. Only written when the actor is an Owner.

OtmanAccounting enforces the sections (`requireSection` in its `lib/auth/session.ts`), not Otman. It saves them on its `AdminUser` at each Otman sign-in. A change made here therefore takes effect on the person's next sign-in from Otman.
