import type { ArchiveLevel } from "@/lib/docArchive/groupShareExpansion";

// Who may change whose access on a folder/item.
//
// Every Archive Admin can manage sharing by default (the live company Admin
// role carries manage_permissions — see ARCHIVE_DEFAULT_ADMIN_ACTIONS in
// context.ts and adminDefaultAccess.ts), but only the folder/item's
// OWNER may affect another Admin: grant, change, block or remove them. A
// non-owner Admin can only manage Viewers. That also covers themselves — a
// non-owner Admin can't change their own access — and the owner, whom
// nobody else can touch. Whole-group (role) rules stay owner-only too,
// since a group can contain Admins; group *shares* from a non-owner instead
// only cover the group's Viewers (shareWithGroup's skipAdmins).
//
// The package's own manage_permissions check still runs on every change;
// this is an extra app-level rule on top of it, enforced in the folder/item
// permissions routes.

export type SharingChangeInput = {
  callerUserId: string;
  ownerUserId: string | null;
  subjectType: "user" | "role";
  subjectId: string;
  // The subject user's Archive level; null for a role subject.
  subjectLevel: ArchiveLevel | null;
};

export type SharingChangeDecision = { ok: true } | { ok: false; reason: "ADMIN_PROTECTED" | "OWNER_PROTECTED" | "OWNER_ONLY" };

export function checkSharingChange(input: SharingChangeInput): SharingChangeDecision {
  if (input.ownerUserId !== null && input.callerUserId === input.ownerUserId) return { ok: true };
  if (input.subjectType === "role") return { ok: false, reason: "OWNER_ONLY" };
  if (input.subjectId === input.ownerUserId) return { ok: false, reason: "OWNER_PROTECTED" };
  if (input.subjectLevel === "ADMIN") return { ok: false, reason: "ADMIN_PROTECTED" };
  return { ok: true };
}

// Only the current owner may hand ownership to someone else. Otherwise any
// Admin could make themselves owner and then change other Admins' access,
// which is exactly what checkSharingChange keeps owner-only. (Automatic
// hand-over when an owner stops being an Admin — ownershipHandover.ts —
// runs server-side and doesn't go through this.)
export function checkOwnershipTransfer(input: { callerUserId: string; ownerUserId: string | null }): SharingChangeDecision {
  return input.ownerUserId !== null && input.callerUserId === input.ownerUserId ? { ok: true } : { ok: false, reason: "OWNER_ONLY" };
}
