import { handleDeletePermission, handleGetPermissions, handlePostPermission } from "@/lib/docArchive/permissionsHandlers";

// Item sharing — same model as folders, see lib/docArchive/permissionsHandlers.ts.

type Params = { params: Promise<{ itemId: string }> };

export async function GET(req: Request, { params }: Params) {
  return handleGetPermissions(req, "item", (await params).itemId);
}

export async function POST(req: Request, { params }: Params) {
  return handlePostPermission(req, "item", (await params).itemId);
}

export async function DELETE(req: Request, { params }: Params) {
  return handleDeletePermission(req, "item", (await params).itemId);
}
