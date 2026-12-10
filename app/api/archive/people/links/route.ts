import { NextResponse } from "next/server";
import { buildArchiveContext } from "@/lib/docArchive/context";
import { requireArchiveMembership } from "@/lib/docArchive/route";
import { linkPerson } from "@/lib/docArchive/people/link";
import { AccountingPeopleError } from "@/lib/integrations/accounting/peopleClient";

/**
 * Links a person in OtmanAccounting to their Archive item, merging their other items into it (lib/docArchive/people/
 * link.ts). Body: { accountingPersonId, mainItemId, mergeItemIds }. Answers { ok: true, notes } — notes are problems
 * after the link was made, to show. Archive admins only.
 */
export async function POST(req: Request) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  const body = await req.json().catch(() => null);
  const accountingPersonId: unknown = body?.accountingPersonId;
  const mainItemId: unknown = body?.mainItemId;
  const mergeItemIds: unknown = body?.mergeItemIds ?? [];
  if (
    typeof accountingPersonId !== "string" ||
    !accountingPersonId ||
    typeof mainItemId !== "string" ||
    !mainItemId ||
    !Array.isArray(mergeItemIds) ||
    !mergeItemIds.every((id): id is string => typeof id === "string" && id.length > 0) ||
    mergeItemIds.length > 20
  ) {
    return NextResponse.json({ ok: false, reason: "INVALID_INPUT" }, { status: 400 });
  }

  const ctx = buildArchiveContext(result.session, result.membership);
  try {
    const linked = await linkPerson(ctx, { accountingPersonId, mainItemId, mergeItemIds });
    if (!linked.ok) return NextResponse.json({ ok: false, reason: linked.reason, message: linked.message }, { status: linked.status });
    return NextResponse.json({ ok: true, notes: linked.notes });
  } catch (error) {
    if (error instanceof AccountingPeopleError) {
      return NextResponse.json({ ok: false, reason: "ACCOUNTING_UNAVAILABLE", message: error.message }, { status: 503 });
    }
    throw error;
  }
}
