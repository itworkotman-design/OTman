// Pin toggles patch the star on already-loaded rows in place (instead of
// refetching the whole listing) — see ARCHIVE_PINS_CHANGED_EVENT.
export type ArchivePinChange = { kind: "folder" | "item"; id: string; pinned: boolean };

export function applyPinChange<T extends { id: string; isPinned: boolean }>(rows: T[], id: string, pinned: boolean): T[] {
  if (!rows.some((row) => row.id === id && row.isPinned !== pinned)) return rows;
  return rows.map((row) => (row.id === id ? { ...row, isPinned: pinned } : row));
}
