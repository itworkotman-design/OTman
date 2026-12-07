"use client";

import CopyButton from "@/app/_components/utils/CopyButton";
import { bookingText, type BookingUiLocale } from "@/lib/booking/bookingUiText";
import { buildOrderSummaryLines, buildOrderSummaryText, type OrderSummaryFields } from "@/lib/booking/orderSummaryText";

// Admin-only quick summary under the partner calculator, so the key order
// details can be read (and copied) without scrolling back up the form.
// Every field is always listed, as a checklist: a green check when it's
// filled in, a red cross when it's missing — a reminder only, it never
// blocks saving. Each filled line has its own copy button (value only); the
// header button copies the whole text (buildOrderSummaryText, line breaks
// included). The order ID is assigned on save, so on a new order it shows a
// neutral "assigned when saved" note instead of a cross.
export default function OrderSummaryCard({ fields, locale = "en" }: { fields: OrderSummaryFields; locale?: BookingUiLocale }) {
  const t = (text: string) => bookingText(locale, text);
  const lines = buildOrderSummaryLines(fields, locale);

  return (
    <section className="w-full customContainer rounded-2xl px-4 mt-4 border border-black/10 bg-white">
      <div className="border-b border-black/10 py-3 flex items-center justify-between gap-2">
        <h2 className="font-bold text-logoblue text-sm uppercase tracking-wide">{t("Order summary")}</h2>
        <CopyButton value={buildOrderSummaryText(fields, locale)} ariaLabel={t("Copy order summary")} className="scale-125" />
      </div>
      <ul className="py-2 text-sm leading-relaxed">
        {lines.map((line) => {
          const filled = line.value !== "";
          const pending = !filled && line.autoAssigned;
          return (
            <li key={line.key} className="flex items-start gap-2 py-0.5">
              <span className="mt-[3px] shrink-0">
                {filled ? <CheckIcon label={t("Filled in")} /> : pending ? <PendingIcon /> : <CrossIcon label={t("Missing")} />}
              </span>
              <p className="min-w-0 flex-1 whitespace-pre-wrap wrap-break-word">
                <span className={filled ? "" : "text-black/50"}>{line.label}:</span>
                {filled ? ` ${line.value}` : pending ? <span className="text-black/40 italic"> {t("Assigned when the order is saved")}</span> : null}
              </p>
              {filled && <CopyButton value={line.value} ariaLabel={`${t("Copy")}: ${line.label}`} className="mt-[3px]" />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CheckIcon({ label }: { label: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-green-600" role="img" aria-label={label}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function CrossIcon({ label }: { label: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-red-600" role="img" aria-label={label}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function PendingIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="text-black/30" aria-hidden="true">
      <path d="M6 12h12" />
    </svg>
  );
}
