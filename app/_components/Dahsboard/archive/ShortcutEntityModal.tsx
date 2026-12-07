"use client";

import { DestinationPicker } from "@/app/_components/Dahsboard/archive/DestinationPicker";
import { useArchiveExplorer } from "@/app/_components/Dahsboard/archive/explorer/ArchiveExplorerContext";

type ShortcutEntityModalProps = {
  itemId: string;
  itemName: string;
  locale: string;
  onClose: () => void;
  onShortcutCreated: () => void;
};

function errorMessage(locale: string, reason: string | undefined): string {
  if (reason === "DUPLICATE") {
    return locale === "nb" ? "Det finnes allerede en snarvei hit." : "A shortcut to this item already exists there.";
  }
  return locale === "nb" ? "Kunne ikke legge til snarvei" : "Failed to add shortcut";
}

// Destination picker for adding a shortcut to an item — same shared
// DestinationPicker UX as MoveEntityModal, but the real item never moves:
// onSubmit POSTs to the shortcut-creation route instead of PATCHing the
// item's folder. Folders are never shortcut-able (only items), so `kind` is
// always "item" here.
export function ShortcutEntityModal({ itemId, itemName, locale, onClose, onShortcutCreated }: ShortcutEntityModalProps) {
  // The explorer tree caches folder listings; refresh the ones it has loaded
  // (source and destination included) so it doesn't keep showing the old place.
  const explorer = useArchiveExplorer();
  return (
    <DestinationPicker
      kind="item"
      entityId={itemId}
      entityName={itemName}
      locale={locale}
      title={locale === "nb" ? "Legg til snarvei" : "Add shortcut"}
      confirmHereLabel={locale === "nb" ? "Legg til snarvei her" : "Add shortcut here"}
      onClose={onClose}
      onSubmit={async (folderId) => {
        const res = await fetch(`/api/archive/items/${itemId}/shortcut`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ folderId }),
        });
        const data = await res.json().catch(() => null);
        return res.ok && data?.ok ? { ok: true } : { ok: false, reason: data?.reason };
      }}
      errorText={(reason) => errorMessage(locale, reason)}
      onSuccess={() => {
        onShortcutCreated();
        explorer?.reloadLoadedChildren();
        onClose();
      }}
    />
  );
}
