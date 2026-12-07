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

// "2026-12-07" → "07.12.2026"; anything else is shown as typed.
function formatDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : value;
}

// The admin order summary under the partner calculator: one "Label: value"
// line per filled-in field, in a fixed order, with the description last
// (inline after its label, its own line breaks kept) so the whole text can be
// copied as-is.
export function buildOrderSummaryText(fields: OrderSummaryFields, locale: BookingUiLocale) {
  const t = (text: string) => bookingText(locale, text);
  const clean = (value: string | null) => (value ?? "").trim();

  const lines = (
    [
      ["Order ID", fields.displayId != null ? String(fields.displayId) : ""],
      ["Order number", clean(fields.orderNumber)],
      ["Delivery date", formatDate(clean(fields.deliveryDate))],
      ["Time window", clean(fields.timeWindow)],
      ["Delivery address", clean(fields.deliveryAddress)],
      ["Customer's phone", clean(fields.phone)],
      ["Customer's email", clean(fields.email)],
    ] as const
  )
    .filter(([, value]) => value !== "")
    .map(([label, value]) => `${t(label)}: ${value}`);

  const description = clean(fields.description).replace(/\r\n?/g, "\n");
  if (description) {
    lines.push(`${t("Description")}: ${description}`);
  }

  return lines.join("\n");
}
