import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ createOrderActionEventMock: vi.fn() }));

vi.mock("@/lib/orders/orderEvents", () => ({
  createOrderActionEvent: mocks.createOrderActionEventMock,
}));

import { buildOrderEmailHistoryEntry, logOrderEmailHistory } from "./orderEmailHistory";

const STAFF = { membershipId: "m1", name: "Kari", email: "kari@otman.no", source: "USER" };

describe("buildOrderEmailHistoryEntry", () => {
  it("received email: the sender is the actor; subject without thread token, preview without the quote", () => {
    expect(
      buildOrderEmailHistoryEntry({
        kind: "received",
        from: { email: "ola@example.com", name: "Ola" },
        subject: "Re: Order 20001 [OTMAN:abc]",
        body: { bodyText: "Can you come at 10?\n\nOn Mon wrote:\n> old", bodyHtml: null },
      }),
    ).toEqual({
      title: "Email received",
      actor: { source: "SYSTEM", name: "Ola", email: "ola@example.com" },
      details: ["From: Ola <ola@example.com>", "Subject: Re: Order 20001", "Can you come at 10?"],
    });
  });

  it("store message from the order view", () => {
    expect(
      buildOrderEmailHistoryEntry({ kind: "store_message", actor: STAFF, subject: "Order 20001", message: "Missing item\n[OTMAN:abc]" }),
    ).toEqual({ title: "Message received", actor: STAFF, details: ["Subject: Order 20001", "Missing item"] });
  });

  it("sent from the Alert Center vs. picked up from Gmail", () => {
    const base = { to: { email: "ola@example.com", name: null }, subject: "Order 20001", message: "We come at 10." };

    expect(buildOrderEmailHistoryEntry({ kind: "sent", via: "app", actor: STAFF, ...base })).toEqual({
      title: "Email sent",
      actor: STAFF,
      details: ["To: ola@example.com", "Subject: Order 20001", "We come at 10."],
    });

    expect(
      buildOrderEmailHistoryEntry({
        kind: "sent",
        via: "gmail",
        actor: { source: "SYSTEM", name: "Otman", email: "post@otman.no" },
        ...base,
        body: { bodyText: null, bodyHtml: "<p>We come at 10.</p>" },
        message: undefined,
      }),
    ).toEqual({
      title: "Email sent from Gmail",
      actor: { source: "SYSTEM", name: "Otman", email: "post@otman.no" },
      details: ["To: ola@example.com", "Subject: Order 20001", "We come at 10."],
    });
  });

  it("failed send keeps the reason", () => {
    expect(
      buildOrderEmailHistoryEntry({
        kind: "failed",
        actor: STAFF,
        to: { email: "ola@example.com", name: "Ola" },
        subject: "Order 20001",
        reason: "GMAIL_OAUTH_SCOPE_MISSING",
      }),
    ).toEqual({
      title: "Email failed to send",
      actor: STAFF,
      details: ["To: Ola <ola@example.com>", "Subject: Order 20001", "Reason: GMAIL_OAUTH_SCOPE_MISSING"],
    });
  });

  it("conversation marked complete, with how many unread messages it cleared", () => {
    expect(buildOrderEmailHistoryEntry({ kind: "completed", actor: STAFF, unreadCount: 2 })).toEqual({
      title: "Conversation marked complete",
      actor: STAFF,
      details: ["2 unread messages cleared"],
    });
    expect(buildOrderEmailHistoryEntry({ kind: "completed", actor: STAFF, unreadCount: 1 }).details).toEqual([
      "1 unread message cleared",
    ]);
    expect(buildOrderEmailHistoryEntry({ kind: "completed", actor: STAFF, unreadCount: 0 }).details).toEqual([]);
  });
});

describe("logOrderEmailHistory", () => {
  beforeEach(() => vi.clearAllMocks());

  it("writes an action event on the order", async () => {
    const at = new Date("2026-12-07T10:00:00.000Z");
    await logOrderEmailHistory({} as never, {
      orderId: "o1",
      companyId: "c1",
      createdAt: at,
      event: { kind: "completed", actor: STAFF, unreadCount: 0 },
    });

    expect(mocks.createOrderActionEventMock).toHaveBeenCalledWith(
      {},
      { orderId: "o1", companyId: "c1", actor: STAFF, title: "Conversation marked complete", details: [], createdAt: at },
    );
  });

  it("never throws: a failed history write must not break receiving or sending email", async () => {
    mocks.createOrderActionEventMock.mockRejectedValueOnce(new Error("db down"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      logOrderEmailHistory({} as never, { orderId: "o1", companyId: "c1", event: { kind: "completed", actor: STAFF, unreadCount: 0 } }),
    ).resolves.toBeUndefined();

    consoleError.mockRestore();
  });
});
