import type { ArchiveContextInput } from "@customprojects/custom-archive";
import { archive } from "@/lib/docArchive/client";
import { reassignItemCode } from "@/lib/docArchive/folderCodes";

// The package's own moveItem (added in the 0.2.0 delivery — see
// custom-archive-backend-feedback.md #3, now resolved upstream) handles the
// actual move: requires `edit` on the item and `create` on the destination
// folder, enforces the archived-status guard on both ends, and is a true
// no-op (no event, unchanged row) when the destination equals the current
// folder. This file now only adds what the package still doesn't know
// about: the host-side display-code bookkeeping.
export type MoveItemResult =
  | { ok: true }
  | { ok: false; reason: "ITEM_NOT_FOUND" | "DESTINATION_NOT_FOUND" | "SAME_FOLDER" };

export async function moveItemToFolder(
  ctx: ArchiveContextInput,
  itemId: string,
  destinationFolderId: string,
): Promise<MoveItemResult> {
  const itemResult = await archive.readItem(ctx, itemId);
  if (!itemResult.ok) return { ok: false, reason: "ITEM_NOT_FOUND" };
  if (itemResult.value.folderId === destinationFolderId) return { ok: false, reason: "SAME_FOLDER" };

  const moveResult = await archive.moveItem(ctx, itemId, { folderId: destinationFolderId });
  // Denials never leak in this package (unauthorized/archived-guard failures
  // and a genuinely missing destination both surface as the same category
  // here) — mapped to DESTINATION_NOT_FOUND like every other route in this
  // integration, matching the established not_found convention.
  if (!moveResult.ok) return { ok: false, reason: "DESTINATION_NOT_FOUND" };

  await reassignItemCode(ctx.companyId, ctx.tenantId, itemId, destinationFolderId);

  return { ok: true };
}
