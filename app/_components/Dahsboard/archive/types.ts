export type ArchiveBusinessStatus = "active" | "inactive" | "draft" | "archived";

export type ArchiveConditionFlags = {
  isDueSoon: boolean;
  isOverdue: boolean;
  isExpiringSoon: boolean;
  isExpired: boolean;
};

export type ArchiveFolderSummary = ArchiveConditionFlags & {
  id: string;
  name: string;
  description: string | null;
  status: ArchiveBusinessStatus;
  dueAt: string | null;
  expiresAt: string | null;
  updatedAt: string;
  entryCount: number;
  viewerCount: number;
  code: string;
  isPinned: boolean;
  ownerUserId: string;
};

export type ArchiveItemSummary = ArchiveConditionFlags & {
  id: string;
  folderId: string;
  name: string;
  description: string | null;
  status: ArchiveBusinessStatus;
  dueAt: string | null;
  expiresAt: string | null;
  updatedAt: string;
  code: string;
  ownerUserId: string;
  isPinned: boolean;
  viewerCount: number;
  // True only for a shortcut's injected display row (see
  // lib/docArchive/shortcuts.ts) — the real item, as seen from a second
  // folder it's been pointed into. Absent/false for a real item row.
  isShortcut?: boolean;
};

// Tenant-scoped tag identity (0.2.0 delivery) — see
// @customprojects/custom-archive's ArchiveTagSummary.
export type ArchiveTagSummary = {
  id: string;
  name: string;
};

export const STATUS_ORDER: ArchiveBusinessStatus[] = ["active", "draft", "inactive", "archived"];

// Archive URLs are the entity's own display code with dots turned into
// slashes (e.g. code "1.2F.3F" -> path "1/2F/3F"), so every folder/item link
// in the UI is built from this rather than the entity's opaque id.
export function codeToUrlPath(code: string): string {
  return code.split(".").join("/");
}

// Matches the otman-archive prototype's SectionPill "lastModified" column
// format (dot-separated, 2-digit year, e.g. "29.07.26") rather than a
// locale-dependent Intl format — this is a fixed display convention, not a
// translated string.
// Shared by FolderSettingsView/ItemSettingsView's "Reminders" accordion row
// subtitle, so reminder/expiry status is visible without opening the
// dropdown at all. Whether the reminder half is "on" is driven by dueAt, not
// recurrenceType — "Once" (no repeat) always has recurrenceType === null but
// is still a real, active reminder as long as a due date is set; checking
// recurrenceType here would make a one-time reminder show no subtitle at
// all, same bug as ReminderSettingsPanel's status dot.
export function formatReminderSubtitle(
  dueAt: string | null,
  recurrenceType: string | null,
  expiresAt: string | null,
  locale: string,
): string | undefined {
  const parts: string[] = [];
  if (dueAt) parts.push(recurrenceType ? (locale === "nb" ? "Gjentar" : "Repeats") : (locale === "nb" ? "Forfaller" : "Due"));
  if (expiresAt) parts.push(locale === "nb" ? "Utløper" : "Expires");
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

// Localized column labels for EntityPill's PillField "entries"/"users"/
// "updated" keys — shared by every list that builds a PillFieldsHeader (see
// EntityPill.tsx) to caption those columns, so the label text always matches
// whichever locale computed the row values themselves.
export function pillFieldLabel(key: "entries" | "users" | "updated", locale: string): string {
  switch (key) {
    case "entries":
      return locale === "nb" ? "Oppføringer" : "Entries";
    case "users":
      return locale === "nb" ? "Brukere" : "Users";
    case "updated":
      return locale === "nb" ? "Oppdatert" : "Updated";
  }
}

export function formatLastModified(iso: string): string {
  const date = new Date(iso);
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear()).slice(-2);
  return `${day}.${month}.${year}`;
}
