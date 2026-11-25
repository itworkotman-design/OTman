import { handleDeletePermission, handleGetPermissions, handlePostPermission } from "@/lib/docArchive/permissionsHandlers";

// Folder sharing. All logic is shared with the item route — see
// lib/docArchive/permissionsHandlers.ts for the model (live Admin default
// with freeze-on-removal, live group sharing, owner-only changes to Admins).

type Params = { params: Promise<{ folderId: string }> };

export async function GET(req: Request, { params }: Params) {
  return handleGetPermissions(req, "folder", (await params).folderId);
}

export async function POST(req: Request, { params }: Params) {
  return handlePostPermission(req, "folder", (await params).folderId);
}

export async function DELETE(req: Request, { params }: Params) {
  return handleDeletePermission(req, "folder", (await params).folderId);
}
