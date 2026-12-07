import type { ArchiveContentSectionType } from "@prisma/client";

// The section types the "Add section" picker offers, in picker order — and
// the only ones the create route accepts. TITLE and TEXT_FIELDS were retired
// in favour of the single TEXT section (one big text area whose font
// formatting covers headings too). They stay in the enum and keep rendering/
// editing wherever they already exist, so older items lose nothing; you just
// can't add new ones.
export const ADDABLE_CONTENT_SECTION_TYPES: readonly ArchiveContentSectionType[] = [
  "TEXT",
  "IMAGES",
  "FILES",
  "SPREADSHEET",
  "YOUTUBE",
];

export function isAddableContentSectionType(type: unknown): type is ArchiveContentSectionType {
  return typeof type === "string" && (ADDABLE_CONTENT_SECTION_TYPES as readonly string[]).includes(type);
}
