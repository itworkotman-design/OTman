// One Save in the Edit user modal applies every change, in this order:
//   enable  — first, so the rest is saved on an active membership (the
//             access and role routes only accept ACTIVE ones)
//   profile — General tab (PATCH …/update)
//   role    — before access, so access is checked against the new role
//             (e.g. an owner always gets everything, lib/users/ownerAccess.ts)
//   appAccess — App access tab (PATCH …/app-access)
//   disable — last, after the edits made before switching it off
// A person who stays disabled has nothing to save: General and App access
// are locked while the form says disabled (isUserFormLocked).

export type UserSaveStep = "enable" | "profile" | "role" | "appAccess" | "disable";

type SaveState = { active: boolean; role: string };

export function planUserSave(initial: SaveState, form: SaveState): UserSaveStep[] {
  if (!initial.active && !form.active) return [];

  return [
    ...(!initial.active && form.active ? (["enable"] as const) : []),
    "profile",
    ...(initial.role !== form.role ? (["role"] as const) : []),
    "appAccess",
    ...(initial.active && !form.active ? (["disable"] as const) : []),
  ];
}

// General and App access can't be edited while the person is (to be)
// disabled; switching Enable on in the modal unlocks them right away.
export function isUserFormLocked(form: { active: boolean }, options: { isCreateMode: boolean }): boolean {
  return !options.isCreateMode && !form.active;
}

export type UserSaveStepResult = { ok: true } | { ok: false; reason: string };

export type UserSaveResult =
  | { ok: true; done: UserSaveStep[] }
  | { ok: false; done: UserSaveStep[]; failedStep: UserSaveStep; reason: string };

// Runs the steps in order and stops at the first failure, reporting which
// steps were already saved so the caller can keep its state in step.
export async function runUserSave(
  steps: UserSaveStep[],
  run: (step: UserSaveStep) => Promise<UserSaveStepResult>,
): Promise<UserSaveResult> {
  const done: UserSaveStep[] = [];

  for (const step of steps) {
    const result = await run(step);
    if (!result.ok) {
      return { ok: false, done, failedStep: step, reason: result.reason };
    }
    done.push(step);
  }

  return { ok: true, done };
}
