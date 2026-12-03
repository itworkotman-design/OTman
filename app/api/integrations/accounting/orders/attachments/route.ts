import { NextResponse } from "next/server";

import { prisma } from "@/lib/db";
import { authenticateAccountingRequest } from "@/lib/integrations/accounting/authenticateAccountingRequest";

/** How many booking numbers one request may ask about. */
const MAX_BOOKINGS = 100;

/** "20614,20615" as booking numbers, or null when any isn't one (or there are none, or too many). */
function parseBookings(value: string | null): number[] | null {
  const parts = (value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!parts.length || parts.length > MAX_BOOKINGS) return null;
  const numbers = parts.map((s) => (/^\d+$/.test(s) ? Number(s) : NaN));
  return numbers.every((n) => Number.isSafeInteger(n) && n > 0) ? [...new Set(numbers)] : null;
}

/**
 * The files attached to orders, by booking number (`?bookings=20614,20615`),
 * for showing an insurance case's order files in the accounting app. Names,
 * types and sizes only: each file is fetched with
 * orders/[displayId]/attachments/[attachmentId]. A booking number Otman
 * doesn't have is left out.
 */
export async function GET(request: Request) {
  const authentication = authenticateAccountingRequest(request);
  if (!authentication.ok) {
    return NextResponse.json({ ok: false, reason: authentication.reason }, { status: authentication.status });
  }

  const bookings = parseBookings(new URL(request.url).searchParams.get("bookings"));
  if (!bookings) {
    return NextResponse.json({ ok: false, reason: "INVALID_BOOKING_NUMBERS" }, { status: 400 });
  }

  try {
    const orders = await prisma.order.findMany({
      where: { companyId: authentication.companyId, displayId: { in: bookings } },
      select: {
        displayId: true,
        orderAttachments: {
          select: { id: true, filename: true, mimeType: true, sizeBytes: true, category: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    return NextResponse.json({
      ok: true,
      orders: orders.map((order) => ({
        bookingNumber: String(order.displayId),
        attachments: order.orderAttachments.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
      })),
    });
  } catch (error) {
    console.error("Accounting order attachments lookup failed", { error: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ ok: false, reason: "SERVICE_UNAVAILABLE" }, { status: 503 });
  }
}
