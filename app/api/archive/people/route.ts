import { NextResponse } from "next/server";
import { buildArchiveContext } from "@/lib/docArchive/context";
import { requireArchiveMembership } from "@/lib/docArchive/route";
import { loadPeopleOverview } from "@/lib/docArchive/people/overview";
import { AccountingPeopleError } from "@/lib/integrations/accounting/peopleClient";

/**
 * The Archive "People" page: the people folders, and OtmanAccounting's people as linked / to link / not in Archive.
 * Archive admins only. 503 ACCOUNTING_UNAVAILABLE (with a message to show) when the accounting app can't be reached.
 */
export async function GET(req: Request) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  const ctx = buildArchiveContext(result.session, result.membership);
  try {
    const overview = await loadPeopleOverview(ctx.companyId, ctx.tenantId, ctx.userId);
    return NextResponse.json({ ok: true, ...overview });
  } catch (error) {
    if (error instanceof AccountingPeopleError) {
      return NextResponse.json({ ok: false, reason: "ACCOUNTING_UNAVAILABLE", message: error.message }, { status: 503 });
    }
    throw error;
  }
}
