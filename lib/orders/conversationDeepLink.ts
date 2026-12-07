// Deep link from the dashboard Conversations widget into an order's Alert
// Center (Conversation tab): /dashboard/booking?conversation=<orderId>, or
// /dashboard/website-orders?… for homepage orders.
export const CONVERSATION_PARAM = "conversation";

export function buildConversationHref(orderId: string, isWebsiteOrder: boolean): string {
  const path = isWebsiteOrder ? "/dashboard/website-orders" : "/dashboard/booking";
  return `${path}?${CONVERSATION_PARAM}=${encodeURIComponent(orderId)}`;
}

export function getConversationOrderId(search: string): string | null {
  return new URLSearchParams(search).get(CONVERSATION_PARAM)?.trim() || null;
}

// The current URL minus the conversation param (path-relative), so closing
// the modal or reloading the page doesn't reopen it.
export function withoutConversationParam(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(CONVERSATION_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}
