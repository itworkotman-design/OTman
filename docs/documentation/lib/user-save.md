# User Save

## Source

- `lib/users/userSave.ts`

## Responsibility

One Save in the Edit user modal applies every change. Enable/Disable is only a form value until then.

## Functions

| Function | Description |
| --- | --- |
| `planUserSave(initial, form)` | Steps in order: `enable` (if turned on), `profile`, `role` (if changed), `appAccess`, `disable` (if turned off). Enable goes first because the role and access routes only accept active memberships; role goes before access so access is checked against the new role. A person who stays disabled has nothing to save. |
| `isUserFormLocked(form, { isCreateMode })` | True for an existing person whose form says disabled: General and App access are greyed out and locked until Enable is switched on. |
| `runUserSave(steps, run)` | Runs the steps in order, stops at the first failure and reports the steps already saved, so the users page can keep its state in step and a second Save doesn't repeat them. |
