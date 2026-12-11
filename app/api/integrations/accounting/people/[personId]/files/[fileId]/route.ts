import { NextResponse } from "next/server";

import { authenticateAccountingRequest } from "@/lib/integrations/accounting/authenticateAccountingRequest";
import { readLinkedPersonFile } from "@/lib/docArchive/people/accountingFiles";
import { fileResponseHeaders } from "@/lib/docArchive/fileResponse";

type RouteContext = { params: Promise<{ personId: string; fileId: string }> };

/** One file on a person's linked Archive item, as a download. 404 unless the file is on that item. */
export async function GET(request: Request, context: RouteContext) {
  const authentication = authenticateAccountingRequest(request);
  if (!authentication.ok) {
    return NextResponse.json({ ok: false, reason: authentication.reason }, { status: authentication.status });
  }

  const { personId, fileId } = await context.params;
  try {
    const file = await readLinkedPersonFile(authentication.companyId, personId, fileId);
    if (!file) return NextResponse.json({ ok: false, reason: "FILE_NOT_FOUND" }, { status: 404 });
    return new NextResponse(new Uint8Array(file.content), {
      headers: fileResponseHeaders({ mimeType: file.mimeType, fileName: file.fileName, sizeBytes: file.sizeBytes }, true),
    });
  } catch (error) {
    console.error("Accounting person file download failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ ok: false, reason: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
}
