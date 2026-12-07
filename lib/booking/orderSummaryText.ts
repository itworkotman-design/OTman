import { bookingText, type BookingUiLocale } from "@/lib/booking/bookingUiText";

export type OrderSummaryFields = {
  // Only a saved order has one, so it's left out while creating.
  displayId?: number | null;
  orderNumber: string | null;
  deliveryDate: string | null;
  timeWindow: string | null;
  deliveryAddress: string | null;
  phone: string | null;
  email: string | null;
  description: string | null;
};

export type OrderSummaryLine = {
  key: keyof OrderSummaryFields;
  label: string;
  // Trimmed and display-formatted; "" when missing.
  value: string;
  // Filled in by the system on save (the order ID), not by the admin — so
  // an empty value isn't something the admin forgot.
  autoAssigned: boolean;
};

// "2026-12-07" → "07.12.2026"; anything else is shown as typed.
function formatDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

// Every summary field in its fixed order, filled in or not — the admin
// summary card shows each one with a filled/missing mark and its own copy
// button. The description keeps its own line breaks (Windows `\r\n`
// normalized to `\n`).
export function buildOrderSummaryLines(fields: OrderSummaryFields, locale: BookingUiLocale): OrderSummaryLine[] {
  const t = (text: string) => bookingText(locale, text);
  const clean = (value: string | null) => (value ?? "").trim();

  const lines: [keyof OrderSummaryFields, string, string][] = [
    ["displayId", "Order ID", fields.displayId != null ? String(fields.displayId) : ""],
    ["orderNumber", "Order number", clean(fields.orderNumber)],
    ["deliveryDate", "Delivery date", formatDate(clean(fields.deliveryDate))],
    ["timeWindow", "Time window", clean(fields.timeWindow)],
    ["deliveryAddress", "Delivery address", clean(fields.deliveryAddress)],
    ["phone", "Customer's phone", clean(fields.phone)],
    ["email", "Customer's email", clean(fields.email)],
    ["description", "Description", clean(fields.description).replace(/\r\n?/g, "\n")],
  ];

  return lines.map(([key, label, value]) => ({ key, label: t(label), value, autoAssigned: key === "displayId" }));
}

// The copyable plain-text summary: one "Label: value" line per filled-in
// field, in the same fixed order, with the description last (inline after
// its label, its own line breaks kept) so the whole text can be copied as-is.
export function buildOrderSummaryText(fields: OrderSummaryFields, locale: BookingUiLocale) {
  return buildOrderSummaryLines(fields, locale)
    .filter((line) => line.value !== "")
    .map((line) => `${line.label}: ${line.value}`)
    .join("\n");
}
