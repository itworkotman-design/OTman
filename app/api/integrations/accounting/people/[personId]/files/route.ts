import { NextResponse } from "next/server";

import { authenticateAccountingRequest } from "@/lib/integrations/accounting/authenticateAccountingRequest";
import { listLinkedPersonFiles } from "@/lib/docArchive/people/accountingFiles";

type RouteContext = { params: Promise<{ personId: string }> };

/**
 * The files on a person's linked Archive item, by section, for their page in the accounting app (Finance users):
 * `{ ok, linked: true, item: { id, name, path }, sections }`, or `{ ok, linked: false }` when they aren't linked.
 */
export async function GET(request: Request, context: RouteContext) {
  const authentication = authenticateAccountingRequest(request);
  if (!authentication.ok) {
    return NextResponse.json({ ok: false, reason: authentication.reason }, { status: authentication.status });
  }

  const { personId } = await context.params;
  try {
    const files = await listLinkedPersonFiles(authentication.companyId, personId);
    return NextResponse.json(files ? { ok: true, linked: true, ...files } : { ok: true, linked: false });
  } catch (error) {
    console.error("Accounting person files lookup failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ ok: false, reason: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
}
