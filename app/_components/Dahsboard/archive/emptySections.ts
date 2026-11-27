// When another section is added, new (never-saved) sections that are still
// empty are dropped — they were added and left blank. Saved sections are
// never removed this way, even empty ones: that would be a real delete.
// `hasContent` asks the section's mounted panel (Title/Text fields/
// Spreadsheet/YouTube); Files/Images sections count as having content when
// they have staged uploads.
export function emptyNewSectionKeys(
  sections: { key: string; id: string | null }[],
  hasContent: (key: string) => boolean,
  keysWithUploads: ReadonlySet<string>,
): string[] {
  return sections
    .filter((section) => section.id === null && !keysWithUploads.has(section.key) && !hasContent(section.key))
    .map((section) => section.key);
}
