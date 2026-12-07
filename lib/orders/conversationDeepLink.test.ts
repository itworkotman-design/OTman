import { describe, expect, it } from "vitest";
import { buildConversationHref, getConversationOrderId, withoutConversationParam } from "./conversationDeepLink";

describe("conversation deep links", () => {
  it("links store orders to the booking archive and homepage orders to website orders", () => {
    expect(buildConversationHref("order 1", false)).toBe("/dashboard/booking?conversation=order%201");
    expect(buildConversationHref("order-2", true)).toBe("/dashboard/website-orders?conversation=order-2");
  });

  it("reads the order id from a query string", () => {
    expect(getConversationOrderId("?conversation=order%201&x=1")).toBe("order 1");
    expect(getConversationOrderId("?conversation=")).toBeNull();
    expect(getConversationOrderId("")).toBeNull();
  });

  it("drops only the conversation param, keeping the path, other params and hash", () => {
    expect(withoutConversationParam("http://localhost/dashboard/booking?conversation=o1")).toBe("/dashboard/booking");
    expect(withoutConversationParam("http://localhost/dashboard/booking?a=1&conversation=o1#top")).toBe(
      "/dashboard/booking?a=1#top",
    );
  });
});
