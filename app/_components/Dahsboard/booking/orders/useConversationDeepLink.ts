"use client";

import { useEffect, useRef } from "react";
import type { OrderRow } from "@/app/_components/Dahsboard/booking/archive/types";
import { getConversationOrderId, withoutConversationParam } from "@/lib/orders/conversationDeepLink";

type OrdersApiResponse = { ok?: boolean; orders?: OrderRow[] };

// Opens the order named by ?conversation=<orderId> once (dashboard
// Conversations widget → booking / website-orders page), then strips the
// param from the URL. Reads window.location instead of useSearchParams so
// the pages need no Suspense boundary. `enabled` waits for the current user
// to load (only admins get the Alert Center).
export function useConversationDeepLink(enabled: boolean, onOpen: (order: OrderRow) => void) {
  const handledRef = useRef(false);

  useEffect(() => {
    if (!enabled || handledRef.current) return;

    const orderId = getConversationOrderId(window.location.search);
    if (!orderId) return;
    handledRef.current = true;
    window.history.replaceState(window.history.state, "", withoutConversationParam(window.location.href));

    void (async () => {
      const params = new URLSearchParams({ orderId, page: "1", rowsPerPage: "1" });
      const res = await fetch(`/api/orders?${params.toString()}`, { credentials: "include", cache: "no-store" }).catch(
        () => null,
      );
      const data = (await res?.json().catch(() => null)) as OrdersApiResponse | null;
      const order = data?.ok ? data.orders?.[0] : undefined;
      if (order) onOpen(order);
    })();
  }, [enabled, onOpen]);
}
