"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { BookingArchiveFilters, BookingArchiveOption } from "./types";
import {
  DEFAULT_BOOKING_ARCHIVE_FILTERS,
  NONE_FILTER_VALUE,
  getAfterTomorrowRange,
  getLastMonthRange,
  getThisMonthRange,
  getThisWeekRange,
  getTodayRange,
  getTomorrowRange,
} from "@/lib/orders/archiveFilters";
import {
  bookingStatusText,
  bookingText,
  type BookingUiLocale,
} from "@/lib/booking/bookingUiText";
import { parseIsoDate, toIsoDate } from "@/lib/dates/isoDate";
import {
  WEEKDAY_LABELS,
  addMonths,
  buildCalendarDays,
  getMonthLabel,
  startOfMonth,
} from "@/lib/dates/calendarMonth";

const DEFAULT_STATUS_OPTIONS = ["pending", "processing", "confirmed", "active", "cancelled", "failed", "completed", "invoiced", "paid"] as const;

type Props = {
  initialApplied: BookingArchiveFilters;
  access: {
    canFilterCreatedBy: boolean;
    canFilterSubcontractor: boolean;
    lockedCreatedById?: string;
    lockedSubcontractorId?: string;
  };
  subcontractors: BookingArchiveOption[];
  creators: BookingArchiveOption[];
  drivers?: BookingArchiveOption[];
  showDriverFilter?: boolean;
  pricelists?: BookingArchiveOption[];
  showPricelistFilter?: boolean;
  pickupAddresses?: BookingArchiveOption[];
  showPickupAddressFilter?: boolean;
  // Website orders also use approved/rejected, which B2B orders never reach.
  statusOptions?: readonly string[];
  onApply: (filters: BookingArchiveFilters) => void;
  onReset: () => void;
  onRefresh?: () => void;
  onDownloadSelectedTable?: () => void;
  downloadSelectedTableDisabled?: boolean;
  downloadSelectedTableLabel?: string;
  displayedOrderCount?: number;
  locale?: BookingUiLocale;
};

const MAX_ARCHIVE_ROWS_PER_PAGE = 10000;

function formatDisplayDate(value: string): string {
  const date = parseIsoDate(value);
  if (!date) return value;

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatRangeLabel(
  fromDate: string,
  toDate: string,
  locale: BookingUiLocale,
): string {
  if (fromDate && toDate) {
    return `${formatDisplayDate(fromDate)} - ${formatDisplayDate(toDate)}`;
  }

  if (fromDate) {
    return `${formatDisplayDate(fromDate)} - ${bookingText(locale, "Select")}`;
  }

  return locale === "nb" ? "Velg datoperiode" : "Select date range";
}

function isIsoWithinRange(value: string, fromDate: string, toDate: string): boolean {
  if (!fromDate || !toDate) return false;
  return value >= fromDate && value <= toDate;
}

function isRangeBoundary(value: string, fromDate: string, toDate: string): boolean {
  return value === fromDate || value === toDate;
}

export default function BookingFilters({
  initialApplied,
  access,
  subcontractors,
  creators,
  drivers = [],
  showDriverFilter = false,
  pricelists = [],
  showPricelistFilter = false,
  pickupAddresses = [],
  showPickupAddressFilter = false,
  statusOptions = DEFAULT_STATUS_OPTIONS,
  onApply,
  onReset,
  onDownloadSelectedTable,
  downloadSelectedTableDisabled = false,
  downloadSelectedTableLabel,
  displayedOrderCount,
  locale = "en",
}: Props) {
  const t = (text: string) => bookingText(locale, text);
  const onApplyRef = useRef(onApply);
  useEffect(() => {
    onApplyRef.current = onApply;
  }, [onApply]);

  const [status, setStatus] = useState(initialApplied.status);
  const [createdById, setCreatedById] = useState(
    access.lockedCreatedById ?? initialApplied.createdById,
  );
  const [subcontractorId, setSubcontractorId] = useState(
    access.lockedSubcontractorId ?? initialApplied.subcontractorId,
  );
  const [selectedDrivers, setSelectedDrivers] = useState<string[]>(
    initialApplied.drivers,
  );
  const [pricelistId, setPricelistId] = useState(initialApplied.pricelistId);
  const [customPickupAddressId, setCustomPickupAddressId] = useState(
    initialApplied.customPickupAddressId,
  );
  const [fromDate, setFromDate] = useState(initialApplied.fromDate);
  const [toDate, setToDate] = useState(initialApplied.toDate);
  const [search, setSearch] = useState(initialApplied.search);
  const [rowsPerPage, setRowsPerPage] = useState<number>(
    initialApplied.rowsPerPage,
  );
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const skipAutoApplyRef = useRef(true);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const initialMonth =
      parseIsoDate(initialApplied.fromDate) ??
      parseIsoDate(initialApplied.toDate) ??
      new Date();
    return startOfMonth(initialMonth);
  });

  const rangeLabel = useMemo(
    () => formatRangeLabel(fromDate, toDate, locale),
    [fromDate, locale, toDate],
  );

  const calendars = useMemo(
    () => [visibleMonth, addMonths(visibleMonth, 1)],
    [visibleMonth],
  );
  const showDisplayedCountPlaceholder =
    rowsPerPage === MAX_ARCHIVE_ROWS_PER_PAGE &&
    Boolean(fromDate || toDate) &&
    typeof displayedOrderCount === "number";
  const rowsPerPageInputValue = showDisplayedCountPlaceholder
    ? ""
    : String(rowsPerPage);
  const rowsPerPagePlaceholder = showDisplayedCountPlaceholder
    ? `${locale === "nb" ? "Viser" : "Showing"} ${displayedOrderCount}`
    : t("Type any number");

  useEffect(() => {
    if (skipAutoApplyRef.current) {
      skipAutoApplyRef.current = false;
      return;
    }

    const timeout = window.setTimeout(() => {
      onApplyRef.current({
        status,
        createdById: access.lockedCreatedById ?? createdById,
        subcontractorId: access.lockedSubcontractorId ?? subcontractorId,
        drivers: selectedDrivers,
        pricelistId,
        customPickupAddressId,
        fromDate,
        toDate,
        search,
        rowsPerPage,
        page: 1,
      });
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [
    access.lockedCreatedById,
    access.lockedSubcontractorId,
    createdById,
    customPickupAddressId,
    selectedDrivers,
    fromDate,
    pricelistId,
    rowsPerPage,
    search,
    status,
    subcontractorId,
    toDate,
  ]);

  const handleReset = () => {
    skipAutoApplyRef.current = true;
    setStatus(DEFAULT_BOOKING_ARCHIVE_FILTERS.status);
    setCreatedById(
      access.lockedCreatedById ?? DEFAULT_BOOKING_ARCHIVE_FILTERS.createdById,
    );
    setSubcontractorId(
      access.lockedSubcontractorId ??
        DEFAULT_BOOKING_ARCHIVE_FILTERS.subcontractorId,
    );
    setSelectedDrivers(DEFAULT_BOOKING_ARCHIVE_FILTERS.drivers);
    setPricelistId(DEFAULT_BOOKING_ARCHIVE_FILTERS.pricelistId);
    setCustomPickupAddressId(DEFAULT_BOOKING_ARCHIVE_FILTERS.customPickupAddressId);
    setFromDate(DEFAULT_BOOKING_ARCHIVE_FILTERS.fromDate);
    setToDate(DEFAULT_BOOKING_ARCHIVE_FILTERS.toDate);
    setSearch(DEFAULT_BOOKING_ARCHIVE_FILTERS.search);
    setRowsPerPage(DEFAULT_BOOKING_ARCHIVE_FILTERS.rowsPerPage);
    setVisibleMonth(startOfMonth(new Date()));
    setDatePickerOpen(false);

    onReset();
  };

  const applyRange = (nextFromDate: string, nextToDate: string) => {
    setFromDate(nextFromDate);
    setToDate(nextToDate);

    const anchorDate = parseIsoDate(nextFromDate) ?? new Date();
    setVisibleMonth(startOfMonth(anchorDate));
  };

  const setToday = () => {
    const range = getTodayRange();
    setRowsPerPage(MAX_ARCHIVE_ROWS_PER_PAGE);
    applyRange(range.fromDate, range.toDate);
  };

  const setTomorrow = () => {
    const range = getTomorrowRange();
    setRowsPerPage(MAX_ARCHIVE_ROWS_PER_PAGE);
    applyRange(range.fromDate, range.toDate);
  };

  const setAfterTomorrow = () => {
    const range = getAfterTomorrowRange();
    setRowsPerPage(MAX_ARCHIVE_ROWS_PER_PAGE);
    applyRange(range.fromDate, range.toDate);
  };

  const setThisWeek = () => {
    const range = getThisWeekRange();
    setRowsPerPage(MAX_ARCHIVE_ROWS_PER_PAGE);
    applyRange(range.fromDate, range.toDate);
  };

  const setThisMonth = () => {
    const range = getThisMonthRange();
    setRowsPerPage(MAX_ARCHIVE_ROWS_PER_PAGE);
    applyRange(range.fromDate, range.toDate);
  };

  const setLastMonth = () => {
    const range = getLastMonthRange();
    setRowsPerPage(MAX_ARCHIVE_ROWS_PER_PAGE);
    applyRange(range.fromDate, range.toDate);
  };

  const clearDateRange = () => {
    setFromDate("");
    setToDate("");
  };

  const handleDaySelect = (selectedDate: string) => {
    if (!fromDate || toDate) {
      setFromDate(selectedDate);
      setToDate("");
      return;
    }

    if (selectedDate < fromDate) {
      setRowsPerPage(MAX_ARCHIVE_ROWS_PER_PAGE);
      setFromDate(selectedDate);
      setToDate(fromDate);
    } else {
      setRowsPerPage(MAX_ARCHIVE_ROWS_PER_PAGE);
      setToDate(selectedDate);
    }

    setDatePickerOpen(false);
  };

  const showStore = access.canFilterCreatedBy;
  const showPartner = access.canFilterSubcontractor;
  const showDriver = showDriverFilter;
  const showPricelist = showPricelistFilter;
  const showPickupAddress = showPickupAddressFilter;

  const dateQuickFilters = [
    { key: "today", label: t("Today"), onClick: setToday },
    { key: "tomorrow", label: t("Tomorrow"), onClick: setTomorrow },
    { key: "afterTomorrow", label: t("After tomorrow"), onClick: setAfterTomorrow },
    { key: "thisWeek", label: t("This week"), onClick: setThisWeek },
    { key: "thisMonth", label: t("This month"), onClick: setThisMonth },
    {
      key: "lastMonth",
      label: locale === "nb" ? "Forrige måned" : "Last month",
      onClick: setLastMonth,
    },
  ];

  const setRowsPerPageQuick = (n: number) => {
    setFromDate("");
    setToDate("");
    setRowsPerPage(n);
  };

  return (
    <section className="customContainer padding-weird-landscape [@media_(orientation:landscape)_and_(max-height:800px)_and_(min-width:900px)]:shadow-none!">
      <div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* Row 1: status + pricelist + pickup address / partner + store */}
          <div
            className={`grid grid-cols-1 gap-3 ${
              [showPricelist, showPickupAddress].filter(Boolean).length > 0 ? "sm:grid-cols-2" : ""
            }`}
          >
            <Field label={t("Status")}>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="customInput padding-weird-landscape text-weird-landscape w-full">
                <option value="">{t("All statuses")}</option>
                {statusOptions.map((option) => (
                  <option key={option} value={option}>
                    {bookingStatusText(locale, option)}
                  </option>
                ))}
              </select>
            </Field>

            {showPricelist && (
              <Field label={t("Pricelist")}>
                <select
                  value={pricelistId}
                  onChange={(e) => setPricelistId(e.target.value)}
                  className="customInput padding-weird-landscape text-weird-landscape w-full"
                >
                  <option value="">{t("All pricelists")}</option>
                  {pricelists.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
            )}

            {showPickupAddress && (
              <Field label={t("Pickup address")}>
                <select
                  value={customPickupAddressId}
                  onChange={(e) => setCustomPickupAddressId(e.target.value)}
                  className="customInput padding-weird-landscape text-weird-landscape w-full"
                >
                  <option value="">{t("All pickup addresses")}</option>
                  {pickupAddresses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>

          {showPartner || showStore || showDriver ? (
            <div
              className={`grid grid-cols-1 gap-3 ${
                [showPartner, showStore, showDriver].filter(Boolean).length > 1
                  ? "sm:grid-cols-2"
                  : ""
              }`}
            >
              {showPartner && (
                <Field label={t("Partner")}>
                  <select
                    value={subcontractorId}
                    onChange={(e) => setSubcontractorId(e.target.value)}
                    className="customInput padding-weird-landscape text-weird-landscape w-full"
                  >
                    <option value="">{t("All partners")}</option>
                    <option value={NONE_FILTER_VALUE}>{t("No partner")}</option>
                    {subcontractors.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              {showStore && (
                <Field label={t("Store")}>
                  <select
                    value={createdById}
                    onChange={(e) => setCreatedById(e.target.value)}
                    className="customInput padding-weird-landscape text-weird-landscape w-full"
                  >
                    <option value="">{t("All stores")}</option>
                    <option value={NONE_FILTER_VALUE}>{t("No store")}</option>
                    {creators.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              {showDriver && (
                <Field label={t("Drivers")}>
                  {/* Each pick narrows the list: an order must have every
                      selected driver. "No driver" replaces any picks. */}
                  <select
                    value=""
                    onChange={(e) => {
                      const picked = e.target.value;
                      if (!picked) return;
                      setSelectedDrivers((current) =>
                        picked === NONE_FILTER_VALUE
                          ? [NONE_FILTER_VALUE]
                          : [
                              ...current.filter((id) => id !== NONE_FILTER_VALUE),
                              picked,
                            ],
                      );
                    }}
                    className="customInput padding-weird-landscape text-weird-landscape w-full"
                  >
                    <option value="">
                      {selectedDrivers.length === 0
                        ? t("All drivers")
                        : t("Add another driver")}
                    </option>
                    {selectedDrivers.length === 0 ? (
                      <option value={NONE_FILTER_VALUE}>{t("No driver")}</option>
                    ) : null}
                    {selectedDrivers.includes(NONE_FILTER_VALUE)
                      ? null
                      : drivers
                          .filter((item) => !selectedDrivers.includes(item.id))
                          .map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.label}
                            </option>
                          ))}
                  </select>
                  {selectedDrivers.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selectedDrivers.map((id) => {
                        const label =
                          id === NONE_FILTER_VALUE
                            ? t("No driver")
                            : (drivers.find((item) => item.id === id)?.label ?? id);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              setSelectedDrivers((current) =>
                                current.filter((value) => value !== id),
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-full bg-logoblue px-2.5 py-1 text-xs font-medium text-white"
                            aria-label={`${t("Remove driver")} ${label}`}
                          >
                            {label}
                            <span aria-hidden="true">×</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </Field>
              )}
            </div>
          ) : (
            <div />
          )}

          {/* Row 2: dates / date quick-select buttons */}
          <Field label={t("Dates")} className="min-w-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setDatePickerOpen((current) => !current)}
                className="customInput padding-weird-landscape text-weird-landscape flex w-full items-center justify-between text-left"
              >
                <span className={fromDate ? "text-black" : "text-neutral-500"}>{rangeLabel}</span>
                <span className="text-xs text-neutral-500 text-weird-landscape">{datePickerOpen ? t("Close") : t("Select")}</span>
              </button>

              {datePickerOpen ? (
                <div className="absolute left-0 top-[calc(100%+8px)] z-20 w-full rounded-xl border border-black/10 bg-white p-3 shadow-xl padding-weird-landscape">
                  <div className="mb-3 flex items-center justify-between gap-2 margin-weird-landscape text-weird-landscape">
                    <button
                      type="button"
                      onClick={() => setVisibleMonth((current) => addMonths(current, -1))}
                      className="customButtonDefault h-9 px-3 padding-weird-landscape height-weird-landscape"
                    >
                      {t("Previous")}
                    </button>
                    <button type="button" onClick={clearDateRange} className="customButtonDefault h-9 px-3 padding-weird-landscape height-weird-landscape">
                      {t("Clear dates")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleMonth((current) => addMonths(current, 1))}
                      className="customButtonDefault h-9 px-3 padding-weird-landscape height-weird-landscape"
                    >
                      {t("Next")}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                    {calendars.map((month) => (
                      <div key={toIsoDate(month)} className="rounded-lg border border-black/5 p-2">
                        <div className="mb-2 text-center text-sm font-semibold capitalize text-logoblue text-weird-landscape">
                          {getMonthLabel(month, locale)}
                        </div>

                        <div className="grid grid-cols-7 gap-1 text-center text-xs text-neutral-500 text-weird-landscape">
                          {WEEKDAY_LABELS[locale].map((label) => (
                            <div key={label} className="py-1">
                              {label}
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-7 gap-1">
                          {buildCalendarDays(month).map((day) => {
                            const inRange = isIsoWithinRange(day.iso, fromDate, toDate);
                            const isBoundary = isRangeBoundary(day.iso, fromDate, toDate);
                            const isPendingStart = fromDate === day.iso && !toDate;

                            return (
                              <button
                                key={day.iso}
                                type="button"
                                onClick={() => handleDaySelect(day.iso)}
                                className={`h-10  rounded-md text-sm transition height-weird-landscape text-weird-landscape ${
                                  isBoundary || isPendingStart
                                    ? "bg-logoblue! text-white font-bold "
                                    : inRange
                                      ? "bg-logoblue/10 text-logoblue"
                                      : day.inCurrentMonth
                                        ? "hover:bg-black/5"
                                        : "text-neutral-300 hover:bg-black/5"
                                }`}
                              >
                                {day.dayOfMonth}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </Field>

          <div>
            {/* Phone: 2-up grid; center the final button only when the count is odd. */}
            <div className="grid grid-cols-2 gap-2 sm:hidden">
              {dateQuickFilters.map((filter, index) => (
                <button
                  key={filter.key}
                  type="button"
                  onClick={filter.onClick}
                  className={`customButtonDefault h-10 whitespace-nowrap px-3 text-weird-landscape padding-weird-landscape ${
                    dateQuickFilters.length % 2 === 1 && index === dateQuickFilters.length - 1
                      ? "col-span-2 w-[calc(50%-0.25rem)] justify-self-center"
                      : "w-full"
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>

            <div className="hidden flex-wrap items-end gap-2 sm:flex">
              {dateQuickFilters.map((filter) => (
                <button
                  key={filter.key}
                  type="button"
                  onClick={filter.onClick}
                  className="customButtonDefault h-10 whitespace-nowrap px-3 text-weird-landscape padding-weird-landscape"
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 3: search / orders per page */}
          <Field label={t("Search")}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("Search ID, name, phone, order no...")}
              className="customInput w-full padding-weird-landscape text-weird-landscape"
            />
          </Field>

          <Field label={t("Orders per page")}>
            <input
              type="text"
              inputMode="numeric"
              value={rowsPerPageInputValue}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") return;
                const n = Number(raw);
                if (!Number.isFinite(n)) return;
                setRowsPerPage(Math.max(1, Math.min(MAX_ARCHIVE_ROWS_PER_PAGE, Math.floor(n))));
              }}
              onBlur={(e) => {
                if (e.target.value === "") {
                  setRowsPerPage(DEFAULT_BOOKING_ARCHIVE_FILTERS.rowsPerPage);
                }
              }}
              className="customInput w-full text-weird-landscape padding-weird-landscape"
              placeholder={rowsPerPagePlaceholder}
            />
          </Field>

          {/* Row 4: (empty) / orders-per-page quick buttons + reset filters */}
          <div />
          <div>
            {/* Phone: 3-up then 2-up grid so the page-size buttons fill each row; Reset Filters centered below */}
            <div className="flex flex-col gap-2 sm:hidden">
              <div className="grid grid-cols-3 gap-2">
                {[10, 25, 50].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRowsPerPageQuick(n)}
                    className="customButtonDefault h-8 w-full px-2 text-xs text-weird-landscape padding-weird-landscape height-weird-landscape"
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[100, 250].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRowsPerPageQuick(n)}
                    className="customButtonDefault h-8 w-full px-2 text-xs text-weird-landscape padding-weird-landscape height-weird-landscape"
                  >
                    {n}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="customButtonEnabled h-10 w-full text-weird-landscape padding-weird-landscape height-weird-landscape"
              >
                {t("Reset Filters")}
              </button>
            </div>

            <div className="hidden items-center justify-between gap-2 sm:flex [@media_(orientation:landscape)_and_(max-height:800px)_and_(min-width:900px)]:gap-1">
              <div className="flex flex-wrap gap-2 [@media_(orientation:landscape)_and_(max-height:800px)_and_(min-width:900px)]:gap-1">
                {[10, 25, 50, 100, 250].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRowsPerPageQuick(n)}
                    className="customButtonDefault h-8 px-2 text-xs text-weird-landscape padding-weird-landscape height-weird-landscape"
                  >
                    {n}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleReset}
                className="customButtonEnabled h-10 text-weird-landscape padding-weird-landscape height-weird-landscape"
              >
                {t("Reset Filters")}
              </button>
            </div>
          </div>
        </div>
      </div>
      {onDownloadSelectedTable ? (
        <div className="mt-4 margin-weird-landscape">
          <button
            type="button"
            onClick={onDownloadSelectedTable}
            disabled={downloadSelectedTableDisabled}
            className="customButtonDefault h-10 disabled:opacity-50! disabled:cursor-auto!"
          >
            {downloadSelectedTableLabel ?? "Last ned valgte"}
          </button>
        </div>
      ) : null}
    </section>
  );

}


function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-xs font-medium text-neutral-600 text-weird-landscape">
        {label}
      </span>
      {children}
    </label>
  );
}
