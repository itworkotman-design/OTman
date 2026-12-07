import { createOrderActionEvent, type OrderEventActor } from "@/lib/orders/orderEvents";
import { buildConversationPreview } from "@/lib/orders/conversationPreview";
import { stripThreadTokenMarkers } from "@/lib/orders/orderEmail";

// The order's email conversation (Alert Center) in the order history: each
// message received or sent, failed sends, and "conversation complete".
// Written as "action" events, like SMS and the selected-orders email.

const HISTORY_PREVIEW_LENGTH = 500;

type Address = { email: string; name?: string | null };
type MessageBody = { bodyText: string | null; bodyHtml: string | null };

export type OrderEmailHistoryEvent =
  // A customer (or anyone outside the app) emailed into the order thread.
  | { kind: "received"; from: Address; subject: string; body: MessageBody }
  // A store wrote from its own order view (contact modal).
  | { kind: "store_message"; actor: OrderEventActor; subject: string; message: string }
  // Sent from the Alert Center (via "app"), or a reply staff sent straight
  // from Gmail that the sync picked up (via "gmail").
  | {
      kind: "sent";
      via: "app" | "gmail";
      actor: OrderEventActor;
      to: Address;
      subject: string;
      message?: string;
      body?: MessageBody;
    }
  | { kind: "failed"; actor: OrderEventActor; to: Address; subject: string; reason: string }
  | { kind: "completed"; actor: OrderEventActor; unreadCount: number };

function formatAddress(address: Address) {
  const name = address.name?.trim();
  return name ? `${name} <${address.email}>` : address.email;
}

function subjectLine(subject: string) {
  const clean = stripThreadTokenMarkers(subject);
  return clean ? [`Subject: ${clean}`] : [];
}

function previewLine(body: MessageBody) {
  const preview = buildConversationPreview(body, HISTORY_PREVIEW_LENGTH);
  return preview ? [preview] : [];
}

export function buildOrderEmailHistoryEntry(event: OrderEmailHistoryEvent): {
  title: string;
  actor: OrderEventActor;
  details: string[];
} {
  switch (event.kind) {
    case "received":
      return {
        title: "Email received",
        actor: { source: "SYSTEM", name: event.from.name?.trim() || event.from.email, email: event.from.email },
        details: [`From: ${formatAddress(event.from)}`, ...subjectLine(event.subject), ...previewLine(event.body)],
      };
    case "store_message":
      return {
        title: "Message received",
        actor: event.actor,
        details: [...subjectLine(event.subject), ...previewLine({ bodyText: event.message, bodyHtml: null })],
      };
    case "sent":
      return {
        title: event.via === "gmail" ? "Email sent from Gmail" : "Email sent",
        actor: event.actor,
        details: [
          `To: ${formatAddress(event.to)}`,
          ...subjectLine(event.subject),
          ...previewLine(event.body ?? { bodyText: event.message ?? null, bodyHtml: null }),
        ],
      };
    case "failed":
      return {
        title: "Email failed to send",
        actor: event.actor,
        details: [`To: ${formatAddress(event.to)}`, ...subjectLine(event.subject), `Reason: ${event.reason}`],
      };
    case "completed":
      return {
        title: "Conversation marked complete",
        actor: event.actor,
        details:
          event.unreadCount > 0
            ? [`${event.unreadCount} unread message${event.unreadCount === 1 ? "" : "s"} cleared`]
            : [],
      };
  }
}

// Never throws: the history entry is a record of the email, so a failed write
// is logged rather than failing (and making a webhook retry) the email itself.
export async function logOrderEmailHistory(
  client: Parameters<typeof createOrderActionEvent>[0],
  input: { orderId: string; companyId: string; createdAt?: Date; event: OrderEmailHistoryEvent },
): Promise<void> {
  const { title, actor, details } = buildOrderEmailHistoryEntry(input.event);

  try {
    await createOrderActionEvent(client, {
      orderId: input.orderId,
      companyId: input.companyId,
      actor,
      title,
      details,
      createdAt: input.createdAt,
    });
  } catch (error) {
    console.error("ORDER EMAIL HISTORY EVENT FAILED", { orderId: input.orderId, title, error });
  }
}
