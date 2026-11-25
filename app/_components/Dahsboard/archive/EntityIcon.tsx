// Leading icon for archive rows (EntityPill) — a filled blue folder for
// folders, an outlined page for items, Windows Explorer-style. Replaces the
// old display-code badge as the row's visual marker; the code itself still
// exists (URLs, PillActions) but isn't shown in the row.
export const ENTITY_ICON_SIZE_CLASS = "h-5 w-5 sm:h-6 sm:w-6";

export function EntityIcon({ kind, muted = false }: { kind: "folder" | "item"; muted?: boolean }) {
  if (kind === "folder") {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={`${ENTITY_ICON_SIZE_CLASS} shrink-0 ${muted ? "text-textColorThird" : "text-logoblue"}`}
        fill="currentColor"
      >
        <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.88a2 2 0 0 1 1.42.59L12.2 6H18.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`${ENTITY_ICON_SIZE_CLASS} shrink-0 text-textColorThird`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h4" />
    </svg>
  );
}
