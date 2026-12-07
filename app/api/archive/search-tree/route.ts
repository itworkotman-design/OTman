import { NextResponse } from "next/server";
import { buildArchiveContext } from "@/lib/docArchive/context";
import { requireArchiveMembership } from "@/lib/docArchive/route";
import { searchArchiveTree } from "@/lib/docArchive/searchArchiveTree";
import { searchArchiveContent } from "@/lib/docArchive/searchArchiveContent";
import { parseSearchMode } from "@/lib/docArchive/searchLimits";

export async function GET(req: Request) {
  const result = await requireArchiveMembership(req);
  if ("error" in result) return result.error;

  const url = new URL(req.url);
  const query = url.searchParams.get("q") ?? "";
  const scopeFolderId = url.searchParams.get("scope")?.trim() || null;
  // "page" = the search results page (larger caps); anything else = the
  // search box's live dropdown.
  const mode = parseSearchMode(url.searchParams.get("mode"));

  const ctx = buildArchiveContext(result.session, result.membership);
  const [results, matches] = await Promise.all([
    searchArchiveTree(ctx.companyId, ctx.tenantId, ctx.userId, scopeFolderId, query, mode),
    searchArchiveContent(ctx.companyId, ctx.tenantId, ctx.userId, scopeFolderId, query, mode),
  ]);

  return NextResponse.json({ ok: true, results, matches });
}
