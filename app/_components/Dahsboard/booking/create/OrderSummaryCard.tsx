"use client";

import CopyButton from "@/app/_components/utils/CopyButton";
import { bookingText, type BookingUiLocale } from "@/lib/booking/bookingUiText";

// Admin-only quick summary under the partner calculator, so the key order
// details can be read (and copied, line breaks included) without scrolling
// back up the form. The text comes from buildOrderSummaryText.
// Always shown (also on a new, still-empty order) so it's there while the
// order is being created as well as when it's edited; the copy button only
// appears once there's text to copy.
export default function OrderSummaryCard({ text, locale = "en" }: { text: string; locale?: BookingUiLocale }) {
  const title = bookingText(locale, "Order summary");
  const isEmpty = !text.trim();

  return (
    <section className="w-full customContainer rounded-2xl px-4 mt-4 border border-black/10 bg-white">
      <div className="border-b border-black/10 py-3 flex items-center justify-between gap-2">
        <h2 className="font-bold text-logoblue text-sm uppercase tracking-wide">{title}</h2>
        <CopyButton value={text} ariaLabel={bookingText(locale, "Copy order summary")} className="scale-125" />
      </div>
      {isEmpty ? (
        <p className="py-3 text-sm text-black/50">
          {bookingText(locale, "Fill in the order to see a summary here.")}
        </p>
      ) : (
        <p className="py-3 text-sm leading-relaxed whitespace-pre-wrap wrap-break-word">{text}</p>
      )}
    </section>
  );
}
