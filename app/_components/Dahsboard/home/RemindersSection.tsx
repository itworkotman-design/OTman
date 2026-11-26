"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { getModuleAccess } from "@/lib/users/access";
import { formatDisplayDate } from "@/lib/dateDisplay";
import { codeToUrlPath } from "@/app/_components/Dahsboard/archive/types";

const SNOOZE_DAYS = 7;
const MAX_ROWS = 10;
// Matches the row's own transition-duration-300 below — how long the
// collapse/fade takes before the row is actually dropped from state.
const ROW_LEAVE_MS = 300;

// One open occurrence of an archive reminder (lib/docArchive/reminders.ts) —
// a folder/item can have several reminders, and a repeating one can
// contribute several rows at once (one per missed/upcoming date). Accept /
// snooze PATCH /api/archive/reminder-occurrences/{occurrenceId}.
type NotificationRow = {
  key: string;
  occurrenceId: string;
  entityKind: "item" | "folder";
  entityId: string;
  code: string;
  name: string;
  description: string | null;
  repeats: boolean;
  date: string | null;
  href: string;
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// True once a row's date is overdue or within the next 24h.
function isDueWithinOneDay(dateIso: string | null): boolean {
  if (!dateIso) return false;
  return new Date(dateIso).getTime() - Date.now() <= ONE_DAY_MS;
}

type OccurrenceApiResult = {
  ok?: boolean;
  occurrences?: Array<{
    id: string;
    entityKind: "item" | "folder";
    entityId: string;
    code: string;
    name: string;
    description: string | null;
    repeats: boolean;
    date: string;
    status: "PENDING" | "SNOOZED";
  }>;
};

// The archive's "things that need attention" list, restyled to match
// DashboardHome's card/row language. Only rendered for members with ARCHIVE
// module access at ADMIN level, since accept/snooze require that level.
export function RemindersSection() {
  const currentUser = useCurrentUser();
  const archiveAccess = currentUser ? getModuleAccess(currentUser, "ARCHIVE") : null;
  const canManage = archiveAccess?.enabled && archiveAccess.level === "ADMIN";

  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingKey, setActingKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [leavingKeys, setLeavingKeys] = useState<Set<string>>(new Set());

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/archive/reminder-occurrences", { credentials: "include", cache: "no-store" });
      const data = (await res.json().catch(() => null)) as OccurrenceApiResult | null;
      const next: NotificationRow[] = (data?.occurrences ?? []).map((occurrence) => ({
        key: `occurrence-${occurrence.id}`,
        occurrenceId: occurrence.id,
        entityKind: occurrence.entityKind,
        entityId: occurrence.entityId,
        code: occurrence.code,
        name: occurrence.name,
        description: occurrence.description,
        repeats: occurrence.repeats,
        date: occurrence.date,
        href: `/dashboard/archive/${codeToUrlPath(occurrence.code)}`,
      }));
      // Already sorted by date server-side.
      setRows(next.slice(0, MAX_ROWS));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canManage) return;
    void loadNotifications();
  }, [canManage, loadNotifications]);

  async function runRowAction(row: NotificationRow, action: "accept" | "snooze") {
    try {
      setActingKey(row.key);
      setActionError("");

      const res = await fetch(`/api/archive/reminder-occurrences/${row.occurrenceId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.reason || "Failed to update");

      // Done/snoozed rows no longer match the list, so collapse this one out
      // locally instead of reloading (a reload re-renders the whole list at
      // once, which reads as a jump rather than the row leaving).
      setLeavingKeys((prev) => new Set(prev).add(row.key));
      window.setTimeout(() => {
        setRows((prev) => prev.filter((r) => r.key !== row.key));
        setLeavingKeys((prev) => {
          const next = new Set(prev);
          next.delete(row.key);
          return next;
        });
      }, ROW_LEAVE_MS);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setActingKey(null);
    }
  }

  if (!canManage) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
        <h2 className="text-base font-semibold text-logoblue">Reminders</h2>

        <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700">
          {rows.length} needing attention
        </span>
      </div>

      <div className="p-6">
        {actionError && <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</div>}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Loading...</div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Nothing to show.</div>
        ) : (
          <div className="grid max-h-120 gap-3 overflow-y-auto pr-1">
            {rows.map((row) => {
              const dueSoon = isDueWithinOneDay(row.date);
              const leaving = leavingKeys.has(row.key);

              return (
              <div
                key={row.key}
                className={`grid transition-all duration-300 ease-in-out ${leaving ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"}`}
              >
              <div className="overflow-hidden">
              <div className={`flex flex-col gap-3 rounded-2xl border px-4 py-4 sm:flex-row sm:items-center sm:justify-between ${dueSoon ? "border-red-400" : "border-slate-200"}`}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-logoblue">{row.code}</span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                      {row.repeats ? "Repeating" : "Reminder"}
                    </span>
                    <span className={`text-sm font-medium ${dueSoon ? "text-red-600" : "text-slate-500"}`}>{formatDisplayDate(row.date)}</span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-baseline gap-2">
                    <Link href={row.href} className="truncate text-base font-semibold text-slate-800 hover:text-logoblue">
                      {row.name}
                    </Link>
                    {row.description && <span className="truncate text-sm text-slate-500">{row.description}</span>}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void runRowAction(row, "accept")}
                    disabled={actingKey === row.key}
                    title="Mark done"
                    aria-label="Mark done"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-logoblue transition-all duration-150 hover:bg-logoblue/10 active:scale-90 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:active:scale-100"
                  >
                    <CheckIcon />
                  </button>
                  <button
                    type="button"
                    onClick={() => void runRowAction(row, "snooze")}
                    disabled={actingKey === row.key}
                    title={`Snooze ${SNOOZE_DAYS} days`}
                    aria-label={`Snooze ${SNOOZE_DAYS} days`}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-logoblue transition-all duration-150 hover:bg-logoblue/10 active:scale-90 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:active:scale-100"
                  >
                    <SnoozeIcon />
                  </button>
                </div>
              </div>
              </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

// Same checkmark glyph used by the old archive-page action column (before
// the reminders block moved here) — icon-only with a native `title` tooltip,
// matching SnoozeIcon's treatment right next to it.
function CheckIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

// Same clock glyph used by the old archive-page action column (before the
// reminders block moved here) — kept icon-only with a native `title` tooltip
// rather than a labeled button.
function SnoozeIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l3 2" />
      <path d="M9 2h6" />
    </svg>
  );
}
