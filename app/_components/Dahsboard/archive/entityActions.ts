// Which per-entry actions a folder/item row offers — shared by the main list's
// row actions (PillActions) and the explorer tree's ⋯ menu, so both follow
// the same rules. Pure, so the rules are unit-tested.

export type EntityActionKey = "pin" | "rename" | "archive" | "move" | "shortcut" | "delete" | "go-to-source" | "copy";

export function entityActionKeys({
  kind,
  canEdit,
  hasOnChanged,
  canPin,
  canCopy,
  isShortcut,
  hasStatus,
  hasCode,
}: {
  kind: "folder" | "item";
  // Archive-admin level — rename/archive/move/shortcut/delete.
  canEdit: boolean;
  // Mutations need a caller that refetches afterwards.
  hasOnChanged: boolean;
  // Pins are personal, so anyone may pin when the caller supports it.
  canPin: boolean;
  canCopy: boolean;
  isShortcut: boolean;
  hasStatus: boolean;
  hasCode: boolean;
}): EntityActionKey[] {
  const canManage = canEdit && hasOnChanged;
  // A shortcut row is a pointer: only removing the pointer, jumping to its
  // source, and copying the link make sense on it.
  const canManageMutations = canManage && !isShortcut;

  const keys: EntityActionKey[] = [];
  if (canPin && !isShortcut) keys.push("pin");
  if (canManageMutations) {
    keys.push("rename");
    if (hasStatus) keys.push("archive");
    keys.push("move");
    if (kind === "item") keys.push("shortcut");
  }
  // Moving a shortcut only moves the pointer (never the source item), so it's
  // offered on shortcut rows too.
  if (canManage && isShortcut) keys.push("move");
  if (canManage) keys.push("delete");
  if (isShortcut && hasCode) keys.push("go-to-source");
  if (canCopy) keys.push("copy");
  return keys;
}

// Feedback after "Add shortcut" created the shortcut in place (next to the
// item, Windows-style), shared by the tree's ⋯ menu and the main list.
export function shortcutInPlaceMessage(
  result: { ok: boolean; reason?: string },
  name: string,
  locale: string,
): { tone: "success" | "error"; message: string } {
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);
  if (result.ok) {
    return {
      tone: "success",
      message: t(`Snarvei til «${name}» laget – dra den dit du vil ha den`, `Shortcut to "${name}" created – drag it where you want it`),
    };
  }
  if (result.reason === "DUPLICATE") return { tone: "error", message: t("Det finnes allerede en snarvei hit.", "There's already a shortcut to this here.") };
  return { tone: "error", message: t("Kunne ikke legge til snarvei.", "Couldn't add the shortcut.") };
}
