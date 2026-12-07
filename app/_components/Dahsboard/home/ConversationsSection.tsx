"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { canViewDashboardSection, getModuleAccess } from "@/lib/users/access";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/dateDisplay";
import { getOrderStatusLabel, getOrderStatusStyle } from "@/lib/orders/statusPresentation";
import { buildConversationHref } from "@/lib/orders/conversationDeepLink";

// One order whose email conversation is waiting on us — see
// app/api/dashboard/conversations/route.ts.
type ConversationRow = {
  orderId: string;
  displayId: number;
  orderNumber: string | null;
  customer: string | null;
  store: string | null;
  deliveryDate: string | null;
  status: string | null;
  isWebsiteOrder: boolean;
  unreadCount: number;
  lastMessage: {
    direction: "INBOUND" | "OUTBOUND";
    failed: boolean;
    from: string;
    subject: string;
    preview: string;
    at: string;
  } | null;
};

type ConversationsApiResult = { ok?: boolean; conversations?: ConversationRow[]; reason?: string };

// Read-only list of orders with pending messages, under Reminders on the
// Dashboard Home. No replying here: each row links to the order's Alert
// Center (Conversation tab) on the booking / website-orders page. Behind the
// per-person Conversations dashboard switch, which needs the Booking app and
// an OWNER/ADMIN role — the same gate as the API.
export function ConversationsSection() {
  const currentUser = useCurrentUser();
  const canSee = Boolean(currentUser && canViewDashboardSection(currentUser, "CONVERSATIONS"));
  // Homepage orders open on Website orders when that page is available to
  // this person; otherwise in the booking archive, which lists them too.
  const canOpenWebsiteOrders = Boolean(currentUser && getModuleAccess(currentUser, "WEBSITE_ORDERS").enabled);

  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/conversations", { credentials: "include", cache: "no-store" });
      const data = (await res.json().catch(() => null)) as ConversationsApiResult | null;
      if (!res.ok || !data?.ok) {
        setError(data?.reason || "Failed to load conversations");
        return;
      }
      setError("");
      setRows(data.conversations ?? []);
    } catch {
      setError("Failed to load conversations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canSee) return;
    void load();

    // Coming back from answering in another tab should drop the row.
    const refresh = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [canSee, load]);

  if (!canSee) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
        <h2 className="text-base font-semibold text-logoblue">Conversations</h2>

        <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700">
          {rows.length} awaiting reply
        </span>
      </div>

      <div className="p-6">
        {error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        ) : loading ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Loading...</div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">No messages waiting.</div>
        ) : (
          <div className="grid max-h-120 gap-3 overflow-y-auto pr-1">
            {rows.map((row) => (
              <ConversationRowLink key={row.orderId} row={row} canOpenWebsiteOrders={canOpenWebsiteOrders} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function ConversationRowLink({ row, canOpenWebsiteOrders }: { row: ConversationRow; canOpenWebsiteOrders: boolean }) {
  const message = row.lastMessage;
  const statusStyle = getOrderStatusStyle(row.status);
  const showStore = row.store && row.store !== row.customer;

  return (
    <Link
      href={buildConversationHref(row.orderId, row.isWebsiteOrder && canOpenWebsiteOrders)}
      className="group block rounded-2xl border border-slate-200 px-4 py-4 transition hover:border-blue-200 hover:bg-blue-50/60"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs font-semibold text-logoblue">#{row.displayId}</span>
        {row.orderNumber && <span className="text-xs text-slate-500">{row.orderNumber}</span>}
        {row.status && (
          <span className="rounded-full px-2.5 py-0.5 text-xs font-medium" style={statusStyle}>
            {getOrderStatusLabel(row.status)}
          </span>
        )}
        {row.isWebsiteOrder && (
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">Website</span>
        )}
        {message?.failed ? (
          <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Failed to send</span>
        ) : row.unreadCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
            {row.unreadCount} unread
          </span>
        ) : null}
        {row.deliveryDate && <span className="text-sm text-slate-500">Delivery {formatDisplayDate(row.deliveryDate)}</span>}
      </div>

      <div className="mt-1 flex flex-wrap items-baseline gap-2">
        <span className="truncate text-base font-semibold text-slate-800 group-hover:text-logoblue">{row.customer || "Unknown customer"}</span>
        {showStore && <span className="truncate text-sm text-slate-500">{row.store}</span>}
      </div>

      {message ? (
        <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-slate-500">
            <span className="truncate font-medium text-slate-700">
              {message.direction === "OUTBOUND" ? "To customer" : message.from}
              {message.subject ? <span className="font-normal text-slate-500"> · {message.subject}</span> : null}
            </span>
            <span className="shrink-0">{formatDisplayDateTime(message.at)}</span>
          </div>
          {message.preview && <p className="mt-1 line-clamp-2 text-sm text-slate-700">{message.preview}</p>}
        </div>
      ) : null}
    </Link>
  );
}
