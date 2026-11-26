"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { RecurrenceType } from "@prisma/client";
import { ReminderRecurrencePicker, type ReminderRecurrenceConfigDraft } from "./ReminderRecurrencePicker";
import { describeReminderSchedule, formatReminderDate } from "./reminderSummary";
import { FILE_ICON_BUTTON_CLASS } from "./FileListRow";
import { PencilIcon, TrashIcon } from "./useEntityActions";
import { findNextRecurrenceDate, isRecurrenceConfigValid } from "@/lib/orders/recurringOrders/occurrenceDates";
import { getOsloDateKey } from "@/lib/dates/isoDate";

type ReminderSettingsPanelProps = {
  kind: "item" | "folder";
  id: string;
  locale: string;
  // After any add/edit/delete, with the new number of reminders (the
  // settings page updates its tab dot and shows its "Saved" toast).
  onChanged?: (count: number) => void;
};

type Reminder = {
  id: string;
  description: string;
  recurrenceType: RecurrenceType | null;
  recurrenceConfig: unknown;
  onceDate: string | null;
  completedAt: string | null;
  nextDate: string | null;
};

const EMPTY_DRAFT_CONFIG: ReminderRecurrenceConfigDraft = { weekdays: [], dayOfMonth: [1], dates: [] };

// Reads either shape `dayOfMonth` may hold — a single legacy number or an
// array — into the picker's always-array draft shape.
function normalizeMonthlyDraftDays(value: unknown): number[] {
  if (typeof value === "number") return [value];
  if (Array.isArray(value)) {
    const days = value.filter((d): d is number => typeof d === "number");
    if (days.length > 0) return days;
  }
  return [1];
}

function toRecurrenceDraft(type: RecurrenceType | null, config: unknown): ReminderRecurrenceConfigDraft {
  const candidate = (config ?? {}) as Record<string, unknown>;
  return {
    weekdays: type === "WEEKLY" && Array.isArray(candidate.weekdays) ? (candidate.weekdays as number[]) : [],
    dayOfMonth: type === "MONTHLY" ? normalizeMonthlyDraftDays(candidate.dayOfMonth) : [1],
    dates: type === "CUSTOM_DATES" && Array.isArray(candidate.dates) ? (candidate.dates as string[]) : [],
  };
}

function toStoredRecurrenceConfig(type: RecurrenceType, draft: ReminderRecurrenceConfigDraft): unknown {
  if (type === "WEEKLY") return { weekdays: draft.weekdays };
  if (type === "MONTHLY") return { dayOfMonth: draft.dayOfMonth };
  return { dates: draft.dates };
}

// The Reminders tab of folder/item settings: any number of reminders, each
// a compact card row (what, when, next date) with edit/delete, edited
// inline. Each reminder shows on the dashboard's Reminders list from
// UPCOMING_WINDOW_DAYS before it's due, and the earliest open one drives the
// folder/item's Overdue / Due soon badge (lib/docArchive/reminders.ts).
// Expiry dates were folded into reminders — a once reminder covers them.
export function ReminderSettingsPanel({ kind, id, locale, onChanged }: ReminderSettingsPanelProps) {
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);
  const basePath = kind === "item" ? `/api/archive/items/${id}` : `/api/archive/folders/${id}`;

  const [reminders, setReminders] = useState<Reminder[] | null>(null);
  const [loadError, setLoadError] = useState("");
  // A reminder's id, "new", or null.
  const [editing, setEditing] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Returns the new count (null when the load failed).
  const load = useCallback(async (): Promise<number | null> => {
    const res = await fetch(`${basePath}/reminders`, { credentials: "include", cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      setReminders(data.reminders ?? []);
      setLoadError("");
      return (data.reminders ?? []).length;
    } else {
      setLoadError(data?.message || data?.reason || "Failed to load reminders");
      setReminders((prev) => prev ?? []);
      return null;
    }
  }, [basePath]);

  useEffect(() => {
    // Fetch-on-mount; setState only happens after the await.
    void load();
  }, [load]);

  async function handleSaved() {
    setEditing(null);
    const count = await load();
    if (count !== null) onChanged?.(count);
  }

  async function handleDelete(reminder: Reminder) {
    const label = reminder.description || describeReminderSchedule(reminder, locale);
    if (!confirm(t(`Slette påminnelsen «${label}»?`, `Delete the reminder "${label}"?`))) return;
    setDeletingId(reminder.id);
    try {
      const res = await fetch(`/api/archive/reminders/${reminder.id}`, { method: "DELETE", credentials: "include" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        alert(t("Kunne ikke slette påminnelsen.", "Couldn't delete the reminder."));
        return;
      }
      const count = await load();
      if (count !== null) onChanged?.(count);
    } finally {
      setDeletingId(null);
    }
  }

  if (reminders === null) {
    return <p className="text-sm text-textColorThird">{t("Laster...", "Loading...")}</p>;
  }

  const showList = reminders.length > 0 || editing === "new";

  return (
    <div className="grid gap-3">
      <p className="text-sm text-textColorThird">
        {t(
          "Påminnelser vises i påminnelseslisten på dashbordet fra 7 dager før de forfaller. Legg til så mange du trenger.",
          "Reminders show up in the dashboard's Reminders list from 7 days before they're due. Add as many as you need.",
        )}
      </p>

      {loadError && <p className="text-sm font-medium text-red-600">{loadError}</p>}

      {showList ? (
        <div className="divide-y divide-lineSecondary rounded-xl border border-lineSecondary">
          {reminders.map((reminder) =>
            editing === reminder.id ? (
              <ReminderEditor
                key={reminder.id}
                locale={locale}
                endpoint={`/api/archive/reminders/${reminder.id}`}
                method="PATCH"
                initial={reminder}
                onCancel={() => setEditing(null)}
                onSaved={() => void handleSaved()}
              />
            ) : (
              <ReminderRow
                key={reminder.id}
                reminder={reminder}
                locale={locale}
                disabled={editing !== null || deletingId === reminder.id}
                onEdit={() => setEditing(reminder.id)}
                onDelete={() => void handleDelete(reminder)}
              />
            ),
          )}
          {editing === "new" && (
            <ReminderEditor
              locale={locale}
              endpoint={`${basePath}/reminders`}
              method="POST"
              initial={null}
              onCancel={() => setEditing(null)}
              onSaved={() => void handleSaved()}
            />
          )}
        </div>
      ) : (
        <p className="text-sm text-textColorThird">{t("Ingen påminnelser ennå.", "No reminders yet.")}</p>
      )}

      {editing === null && (
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-lineSecondary py-3 text-sm font-medium text-textColorThird transition hover:border-logoblue hover:bg-logoblue/3 hover:text-logoblue"
        >
          <span className="text-lg leading-none">+</span>
          {t("Legg til påminnelse", "Add reminder")}
        </button>
      )}
    </div>
  );
}

function ReminderRow({
  reminder,
  locale,
  disabled,
  onEdit,
  onDelete,
}: {
  reminder: Reminder;
  locale: string;
  disabled: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);
  const today = getOsloDateKey();
  const done = !reminder.recurrenceType && reminder.completedAt !== null;
  const overdue = !done && reminder.nextDate !== null && reminder.nextDate < today;

  let status: { text: string; className: string } | null = null;
  if (done) status = { text: t("Fullført", "Done"), className: "text-green-600" };
  else if (!reminder.nextDate) status = { text: t("Ingen kommende datoer", "No upcoming dates"), className: "text-textColorThird" };
  else if (overdue) status = { text: t(`Forfalt ${formatReminderDate(reminder.nextDate, locale)}`, `Overdue since ${formatReminderDate(reminder.nextDate, locale)}`), className: "font-medium text-red-600" };
  else if (reminder.nextDate === today) status = { text: t("I dag", "Today"), className: "font-medium text-logoblue" };
  else if (reminder.recurrenceType) status = { text: t(`Neste: ${formatReminderDate(reminder.nextDate, locale)}`, `Next: ${formatReminderDate(reminder.nextDate, locale)}`), className: "text-textColorSecond" };

  return (
    <div className={`flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-black/2 ${done ? "opacity-60" : ""}`}>
      <span
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${overdue ? "bg-red-50 text-red-600" : "bg-logoblue/10 text-logoblue"}`}
        aria-hidden="true"
      >
        {reminder.recurrenceType ? <RepeatGlyph /> : <BellGlyph />}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`truncate font-medium ${reminder.description ? "text-textcolor" : "italic text-textColorThird"}`}>
          {reminder.description || t("Uten beskrivelse", "No description")}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-textColorThird">
          <span>{describeReminderSchedule(reminder, locale)}</span>
          {status && (
            <>
              <span aria-hidden="true">·</span>
              <span className={status.className}>{status.text}</span>
            </>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          className={`${FILE_ICON_BUTTON_CLASS} text-textColorThird hover:bg-logoblue/10 hover:text-logoblue`}
          onClick={onEdit}
          disabled={disabled}
          title={t("Rediger", "Edit")}
          aria-label={t("Rediger", "Edit")}
        >
          <PencilIcon />
        </button>
        <button
          type="button"
          className={`${FILE_ICON_BUTTON_CLASS} text-textColorThird hover:bg-red-50 hover:text-red-600`}
          onClick={onDelete}
          disabled={disabled}
          title={t("Slett", "Delete")}
          aria-label={t("Slett", "Delete")}
        >
          <TrashIcon />
        </button>
      </div>
    </div>
  );
}

function ReminderEditor({
  locale,
  endpoint,
  method,
  initial,
  onCancel,
  onSaved,
}: {
  locale: string;
  endpoint: string;
  method: "POST" | "PATCH";
  initial: Reminder | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType | null>(initial?.recurrenceType ?? null);
  const [config, setConfig] = useState<ReminderRecurrenceConfigDraft>(
    initial ? toRecurrenceDraft(initial.recurrenceType, initial.recurrenceConfig) : EMPTY_DRAFT_CONFIG,
  );
  const [onceDate, setOnceDate] = useState(initial?.onceDate ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const storedConfig = useMemo(() => (recurrenceType ? toStoredRecurrenceConfig(recurrenceType, config) : null), [recurrenceType, config]);
  const nextDate = useMemo(
    () => (recurrenceType ? findNextRecurrenceDate(recurrenceType, storedConfig, getOsloDateKey()) : onceDate || null),
    [recurrenceType, storedConfig, onceDate],
  );

  async function handleSave() {
    setError("");
    if (!recurrenceType && !onceDate) {
      setError(t("Velg en dato.", "Pick a date."));
      return;
    }
    if (recurrenceType && !isRecurrenceConfigValid(recurrenceType, storedConfig)) {
      setError(t("Velg minst én ukedag eller dato.", "Select at least one weekday or date."));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(endpoint, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, recurrenceType, recurrenceConfig: storedConfig, onceDate: recurrenceType ? null : onceDate }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError(data?.message || data?.reason || t("Kunne ikke lagre.", "Couldn't save."));
        return;
      }
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-3 bg-logoblue/3 px-3 py-3">
      <input
        type="text"
        className="customInput w-full"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={500}
        placeholder={t("Hva skal gjøres? F.eks. «Forny forsikring»", 'What needs doing? E.g. "Renew insurance"')}
        aria-label={t("Beskrivelse", "Description")}
        disabled={saving}
        autoFocus
      />

      <ReminderRecurrencePicker
        recurrenceType={recurrenceType}
        onRecurrenceTypeChange={setRecurrenceType}
        recurrenceConfig={config}
        onRecurrenceConfigChange={setConfig}
        onceDate={onceDate}
        onOnceDateChange={setOnceDate}
        locale={locale}
        disabled={saving}
      />

      {recurrenceType && (
        <p className="text-sm text-textColorSecond">
          {nextDate
            ? t(`Første påminnelse: ${formatReminderDate(nextDate, locale)}`, `First reminder: ${formatReminderDate(nextDate, locale)}`)
            : t("Velg minst én ukedag eller dato.", "Select at least one weekday or date.")}
        </p>
      )}

      {error && <p className="text-sm font-medium text-red-600">{error}</p>}

      <div className="flex justify-end gap-2">
        <button type="button" className="customButtonDefault h-9 px-4" onClick={onCancel} disabled={saving}>
          {t("Avbryt", "Cancel")}
        </button>
        <button type="button" className="customButtonEnabled h-9 px-5" onClick={() => void handleSave()} disabled={saving}>
          {saving ? t("Lagrer...", "Saving...") : t("Lagre", "Save")}
        </button>
      </div>
    </div>
  );
}

function BellGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function RepeatGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m17 2 4 4-4 4" />
      <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
      <path d="m7 22-4-4 4-4" />
      <path d="M21 13v1a4 4 0 0 1-4 4H3" />
    </svg>
  );
}
