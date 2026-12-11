import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { authenticateAccountingRequest } from "@/lib/integrations/accounting/authenticateAccountingRequest";
import { AccountingPeopleError, getAccountingPerson } from "@/lib/integrations/accounting/peopleClient";
import { syncLinkedItem } from "@/lib/docArchive/people/sync";

type RouteContext = { params: Promise<{ personId: string }> };

/**
 * The accounting app says a person changed (saved, or set inactive): Otman reads them back and renames / moves their
 * Archive item to fit (lib/docArchive/people/sync.ts). Body: `{ otmanUserId? }`, the Otman user who made the change,
 * tried first for the Archive changes. `{ ok, linked: false }` for someone who isn't linked.
 */
export async function POST(request: Request, context: RouteContext) {
  const authentication = authenticateAccountingRequest(request);
  if (!authentication.ok) {
    return NextResponse.json({ ok: false, reason: authentication.reason }, { status: authentication.status });
  }

  const { personId } = await context.params;
  const body = await request.json().catch(() => null);
  const otmanUserId = typeof body?.otmanUserId === "string" && body.otmanUserId ? body.otmanUserId : null;

  try {
    const link = await prisma.archivePersonLink.findUnique({ where: { accountingPersonId: personId } });
    if (!link || link.companyId !== authentication.companyId) return NextResponse.json({ ok: true, linked: false });

    const person = await getAccountingPerson(personId, otmanUserId ?? link.createdByUserId);
    const synced = await syncLinkedItem(link, person, [otmanUserId]);
    return NextResponse.json({ ok: true, linked: true, renamed: synced.renamed, moved: synced.moved });
  } catch (error) {
    if (error instanceof AccountingPeopleError) {
      return NextResponse.json({ ok: false, reason: "ACCOUNTING_UNAVAILABLE" }, { status: 503 });
    }
    console.error("Accounting person sync failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ ok: false, reason: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
}
