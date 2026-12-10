import { NextResponse } from "next/server";
import { buildArchiveContext } from "@/lib/docArchive/context";
import { requireArchiveMembership } from "@/lib/docArchive/route";
import { isPeopleFolderKey, setPeopleFolder } from "@/lib/docArchive/people/folders";

/** Sets one of the people folders. Body: { key: "employee" | "partner" | "inactive", folderId }. Archive admins only. */
export async function PUT(req: Request) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  const body = await req.json().catch(() => null);
  const key: unknown = body?.key;
  const folderId: unknown = body?.folderId;
  if (!isPeopleFolderKey(key) || typeof folderId !== "string" || !folderId) {
    return NextResponse.json({ ok: false, reason: "INVALID_INPUT" }, { status: 400 });
  }

  const ctx = buildArchiveContext(result.session, result.membership);
  if (!(await setPeopleFolder(ctx, key, folderId))) {
    return NextResponse.json({ ok: false, reason: "FOLDER_NOT_FOUND" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
