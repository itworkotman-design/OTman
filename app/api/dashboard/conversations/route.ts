import { NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { requireDashboardSection } from "@/lib/users/requireDashboardSection";
import { buildConversationPreview } from "@/lib/orders/conversationPreview";
import { stripThreadTokenMarkers } from "@/lib/orders/orderEmail";

const MAX_CONVERSATIONS = 50;

// Dashboard "Conversations" widget: orders whose email conversation is
// waiting on the company (a customer/store wrote, or a send failed) — the
// same needsEmailAttention/unreadInboundEmailCount flags that light up the
// booking archive's alert column. Read-only; replying happens in the order's
// Alert Center, which the widget links to. Behind the per-person
// Conversations dashboard switch, which needs the Booking app and an
// OWNER/ADMIN role — the people who see those flags in the archive (order
// creators see their own, different, "unread admin reply" state).
export async function GET(req: Request) {
  const session = await getAuthenticatedSession(req);

  // Dashboard app + the Conversations switch + Booking app + owner/admin role
  // (canViewDashboardSection / lib/users/dashboardSections.ts).
  const gate = await requireDashboardSection(session, "CONVERSATIONS");
  if (!gate.ok) return gate.response;
  if (!session?.activeCompanyId) return NextResponse.json({ ok: false, reason: "UNAUTHORIZED" }, { status: 401 });

  const companyId = session.activeCompanyId;
  const orders = await prisma.order.findMany({
    where: {
      companyId,
      OR: [{ needsEmailAttention: true }, { unreadInboundEmailCount: { gt: 0 } }],
    },
    orderBy: [{ lastInboundEmailAt: { sort: "desc", nulls: "last" } }, { displayId: "desc" }],
    take: MAX_CONVERSATIONS,
    select: {
      id: true,
      displayId: true,
      orderNumber: true,
      customerName: true,
      customerLabel: true,
      deliveryDate: true,
      status: true,
      isWebsiteOrder: true,
      unreadInboundEmailCount: true,
      emailMessages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          direction: true,
          status: true,
          subject: true,
          bodyText: true,
          bodyHtml: true,
          fromName: true,
          fromEmail: true,
          createdAt: true,
        },
      },
    },
  });

  return NextResponse.json({
    ok: true,
    conversations: orders.map((order) => {
      const message = order.emailMessages[0];

      return {
        orderId: order.id,
        displayId: order.displayId,
        orderNumber: order.orderNumber,
        customer: order.customerName?.trim() || order.customerLabel?.trim() || null,
        store: order.customerLabel,
        deliveryDate: order.deliveryDate,
        status: order.status,
        isWebsiteOrder: order.isWebsiteOrder,
        unreadCount: order.unreadInboundEmailCount,
        lastMessage: message
          ? {
              direction: message.direction,
              failed: message.status === "FAILED",
              from: message.fromName?.trim() || message.fromEmail,
              subject: stripThreadTokenMarkers(message.subject),
              preview: buildConversationPreview(message),
              at: message.createdAt.toISOString(),
            }
          : null,
      };
    }),
  });
}
