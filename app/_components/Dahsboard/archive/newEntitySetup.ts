import type { ArchiveBusinessStatus } from "./types";

// The extra setup the "Add new" dialog (AddEntityModal) runs right after
// creating a folder/item: tags, access (coworkers + groups), status and
// owner. Pure planning so the order is testable — ownership is handed over
// LAST, because after that the creator is no longer the owner and can't
// change admins' access any more (lib/docArchive/sharingGuard.ts).

export type SetupStep = { method: "POST" | "PATCH"; path: string; body: Record<string, unknown> };

export type NewEntitySetupInput = {
  kind: "folder" | "item";
  id: string;
  creatorUserId: string;
  tags: string[];
  userIds: string[];
  groupIds: string[];
  status: ArchiveBusinessStatus;
  ownerUserId: string;
};

export function planNewEntitySetup(input: NewEntitySetupInput): SetupStep[] {
  const base = input.kind === "folder" ? `/api/archive/folders/${input.id}` : `/api/archive/items/${input.id}`;
  const steps: SetupStep[] = [];

  const seenTags = new Set<string>();
  for (const raw of input.tags) {
    const name = raw.trim();
    const key = name.toLowerCase();
    if (!name || seenTags.has(key)) continue;
    seenTags.add(key);
    steps.push({ method: "POST", path: `${base}/tags`, body: { name } });
  }

  const newOwner = input.ownerUserId !== input.creatorUserId ? input.ownerUserId : null;
  for (const userId of input.userIds) {
    // The new owner gets full access as owner — no separate share needed.
    if (userId === newOwner) continue;
    steps.push({ method: "POST", path: `${base}/permissions`, body: { subjectType: "user", subjectId: userId } });
  }
  for (const groupId of input.groupIds) {
    steps.push({ method: "POST", path: `${base}/permissions`, body: { subjectType: "role", subjectId: groupId } });
  }

  if (input.status !== "active") {
    steps.push({ method: "PATCH", path: `${base}/status`, body: { status: input.status } });
  }

  if (newOwner) {
    steps.push({ method: "PATCH", path: `${base}/owner`, body: { ownerUserId: newOwner } });
  }

  return steps;
}
