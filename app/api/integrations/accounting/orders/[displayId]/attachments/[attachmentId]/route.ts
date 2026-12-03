import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { authenticateAccountingRequest } from "@/lib/integrations/accounting/authenticateAccountingRequest";
import { readOrderAttachment } from "@/lib/orders/readOrderAttachment";

type RouteContext = { params: Promise<{ displayId: string; attachmentId: string }> };

function parseDisplayId(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const displayId = Number(value);
  return Number.isSafeInteger(displayId) && displayId > 0 ? displayId : null;
}

/**
 * One file attached to an order, by booking number and attachment ID, for
 * downloading from an insurance case in the accounting app. The file must be
 * on that order, in the company: the bytes themselves, never a signed URL.
 */
export async function GET(request: Request, context: RouteContext) {
  const authentication = authenticateAccountingRequest(request);
  if (!authentication.ok) {
    return NextResponse.json({ ok: false, reason: authentication.reason }, { status: authentication.status });
  }

  const params = await context.params;
  const displayId = parseDisplayId(params.displayId);
  if (displayId === null) {
    return NextResponse.json({ ok: false, reason: "INVALID_BOOKING_NUMBER" }, { status: 400 });
  }

  try {
    const attachment = await prisma.orderAttachment.findFirst({
      where: { id: params.attachmentId, order: { companyId: authentication.companyId, displayId } },
      select: { filename: true, mimeType: true, storagePath: true, sourceUrl: true },
    });
    if (!attachment) {
      return NextResponse.json({ ok: false, reason: "ATTACHMENT_NOT_FOUND" }, { status: 404 });
    }

    const file = await readOrderAttachment(attachment);
    if (!file) {
      return NextResponse.json({ ok: false, reason: "ATTACHMENT_FILE_NOT_FOUND" }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": file.contentType || "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(attachment.filename)}`,
        "Content-Length": String(file.bytes.length),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Accounting order attachment download failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ ok: false, reason: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
}
