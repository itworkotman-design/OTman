import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { archive } from "@/lib/docArchive/client";
import { buildArchiveContext } from "@/lib/docArchive/context";
import { archiveErrorStatus, requireArchiveMembership } from "@/lib/docArchive/route";
import { AccountingPeopleError, updateAccountingPerson } from "@/lib/integrations/accounting/peopleClient";

// Renames an item. A person's item (ArchivePersonLink) is named after them, so the person in the accounting app is
// renamed too: the item first (the archive package checks this user may), then Accounting; when Accounting can't take
// the new name, the item gets its old one back and the refusal is shown.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const result = await requireArchiveMembership(req, { requireAdmin: true });
  if ("error" in result) return result.error;

  const { itemId } = await params;
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";

  if (!name) {
    return NextResponse.json({ ok: false, reason: "INVALID_INPUT" }, { status: 400 });
  }

  const ctx = buildArchiveContext(result.session, result.membership);
  const link = await prisma.archivePersonLink.findUnique({ where: { itemId } });
  const personLink = link && link.companyId === ctx.companyId ? link : null;
  const before = personLink ? await archive.readItem(ctx, itemId) : null;

  const renameResult = await archive.renameItem(ctx, itemId, { name });

  if (!renameResult.ok) {
    return NextResponse.json(
      { ok: false, reason: renameResult.error.category, message: renameResult.error.message },
      { status: archiveErrorStatus(renameResult.error.category) },
    );
  }

  if (personLink) {
    try {
      await updateAccountingPerson(personLink.accountingPersonId, { name }, ctx.userId);
    } catch (error) {
      if (!(error instanceof AccountingPeopleError)) throw error;
      if (before?.ok) await archive.renameItem(ctx, itemId, { name: before.value.name });
      const unavailable = error.reason === "UNAVAILABLE";
      return NextResponse.json(
        { ok: false, reason: unavailable ? "ACCOUNTING_UNAVAILABLE" : error.reason, message: error.message },
        { status: unavailable ? 503 : error.status },
      );
    }
  }

  return NextResponse.json({ ok: true, item: renameResult.value });
}
