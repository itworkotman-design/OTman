"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { RecurrenceType } from "@prisma/client";
import { ReminderRecurrencePicker, type ReminderRecurrenceConfigDraft } from "./ReminderRecurrencePicker";
import { describeReminderSchedule, formatReminderDate } from "./reminderSummary";
import { FILE_ICON_BUTTON_CLASS } from "./FileListRow";
import { PencilIcon, TrashIcon } from "./useEntityActions";
import { findNextRecurrenceDate, isRecurrenceConfigValid } from "@/lib/orders/recurringOrders/occurrenceDates";
import { getOsloDateKey } from "@/lib/dates/isoDate";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import type { ArchiveCoworker, ArchiveRoleOption } from "./FolderSharingPanel";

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
  // Both empty = every archive admin.
  recipientUserIds: string[];
  recipientRoleIds: string[];
};

// Who a reminder can be shown to: archive admins (viewers can't be put on a
// reminder) and archive groups, by id → display name.
type RecipientDirectory = { users: Map<string, string>; groups: Map<string, string> };

const EMPTY_DIRECTORY: RecipientDirectory = { users: new Map(), groups: new Map() };

function recipientNames(reminder: Pick<Reminder, "recipientUserIds" | "recipientRoleIds">, directory: RecipientDirectory, locale: string): string[] {
  const unknown = locale === "nb" ? "Ukjent" : "Unknown";
  return [
    ...reminder.recipientUserIds.map((id) => directory.users.get(id) ?? unknown),
    ...reminder.recipientRoleIds.map((id) => directory.groups.get(id) ?? unknown),
  ];
}

// Archive admins (the caller included, as "you") + groups, for the picker.
function useRecipientDirectory(locale: string): RecipientDirectory {
  const currentUser = useCurrentUser();
  const [directory, setDirectory] = useState<RecipientDirectory>(EMPTY_DIRECTORY);

  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    void (async () => {
      const [coworkersRes, rolesRes] = await Promise.all([
        fetch("/api/archive/coworkers", { credentials: "include", cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("/api/archive/roles", { credentials: "include", cache: "no-store" }).then((r) => r.json()).catch(() => null),
      ]);
      if (cancelled) return;
      const users = new Map<string, string>();
      users.set(currentUser.id, `${currentUser.username || currentUser.email} (${locale === "nb" ? "deg" : "you"})`);
      for (const coworker of (coworkersRes?.coworkers ?? []) as ArchiveCoworker[]) {
        if (coworker.archiveLevel === "ADMIN") users.set(coworker.userId, coworker.username || coworker.email);
      }
      const groups = new Map<string, string>();
      for (const role of (rolesRes?.roles ?? []) as ArchiveRoleOption[]) groups.set(role.id, role.name);
      setDirectory({ users, groups });
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser, locale]);

  return directory;
}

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
// Each reminder can be addressed to archive admins and/or groups; only they
// see it on their dashboard (nobody chosen = every archive admin).
export function ReminderSettingsPanel({ kind, id, locale, onChanged }: ReminderSettingsPanelProps) {
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);
  const basePath = kind === "item" ? `/api/archive/items/${id}` : `/api/archive/folders/${id}`;
  const directory = useRecipientDirectory(locale);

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
                directory={directory}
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
                directory={directory}
                disabled={editing !== null || deletingId === reminder.id}
                onEdit={() => setEditing(reminder.id)}
                onDelete={() => void handleDelete(reminder)}
              />
            ),
          )}
          {editing === "new" && (
            <ReminderEditor
              locale={locale}
              directory={directory}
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
  directory,
  disabled,
  onEdit,
  onDelete,
}: {
  reminder: Reminder;
  locale: string;
  directory: RecipientDirectory;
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
        <p className="flex min-w-0 items-center gap-1.5 text-xs text-textColorThird">
          <PeopleGlyph />
          <span className="truncate">
            {reminder.recipientUserIds.length + reminder.recipientRoleIds.length === 0
              ? t("Alle arkivadministratorer", "All archive admins")
              : `${t("For", "For")}: ${recipientNames(reminder, directory, locale).join(", ")}`}
          </span>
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
  directory,
  endpoint,
  method,
  initial,
  onCancel,
  onSaved,
}: {
  locale: string;
  endpoint: string;
  directory: RecipientDirectory;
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
  const [recipientUserIds, setRecipientUserIds] = useState<string[]>(initial?.recipientUserIds ?? []);
  const [recipientRoleIds, setRecipientRoleIds] = useState<string[]>(initial?.recipientRoleIds ?? []);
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
        body: JSON.stringify({
          description,
          recurrenceType,
          recurrenceConfig: storedConfig,
          onceDate: recurrenceType ? null : onceDate,
          recipientUserIds,
          recipientRoleIds,
        }),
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

      <RecipientPicker
        directory={directory}
        locale={locale}
        userIds={recipientUserIds}
        roleIds={recipientRoleIds}
        onUserIdsChange={setRecipientUserIds}
        onRoleIdsChange={setRecipientRoleIds}
        disabled={saving}
      />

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

// "Show to": chips for the chosen admins/groups plus a dropdown to add more.
// Nobody chosen = every archive admin.
function RecipientPicker({
  directory,
  locale,
  userIds,
  roleIds,
  onUserIdsChange,
  onRoleIdsChange,
  disabled,
}: {
  directory: RecipientDirectory;
  locale: string;
  userIds: string[];
  roleIds: string[];
  onUserIdsChange: (ids: string[]) => void;
  onRoleIdsChange: (ids: string[]) => void;
  disabled: boolean;
}) {
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);
  const unknown = t("Ukjent", "Unknown");
  const availableUsers = [...directory.users].filter(([id]) => !userIds.includes(id));
  const availableGroups = [...directory.groups].filter(([id]) => !roleIds.includes(id));
  const chips = [
    ...userIds.map((id) => ({ key: `user:${id}`, label: directory.users.get(id) ?? unknown, group: false, remove: () => onUserIdsChange(userIds.filter((x) => x !== id)) })),
    ...roleIds.map((id) => ({ key: `role:${id}`, label: directory.groups.get(id) ?? unknown, group: true, remove: () => onRoleIdsChange(roleIds.filter((x) => x !== id)) })),
  ];

  function handleAdd(value: string) {
    const [type, id] = value.split(":");
    if (type === "user") onUserIdsChange([...userIds, id]);
    if (type === "role") onRoleIdsChange([...roleIds, id]);
  }

  return (
    <div className="grid gap-1.5">
      <span className="text-sm text-textColorThird">{t("Vis til", "Show to")}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {chips.length === 0 && (
          <span className="rounded-full bg-black/5 px-3 py-1 text-sm text-textColorSecond">{t("Alle arkivadministratorer", "All archive admins")}</span>
        )}
        {chips.map((chip) => (
          <span key={chip.key} className="inline-flex items-center gap-1 rounded-full bg-logoblue/10 py-1 pl-3 pr-1 text-sm text-logoblue">
            {chip.group && <PeopleGlyph />}
            {chip.label}
            <button
              type="button"
              onClick={chip.remove}
              disabled={disabled}
              className="grid h-5 w-5 place-items-center rounded-full hover:bg-logoblue/15"
              aria-label={t(`Fjern ${chip.label}`, `Remove ${chip.label}`)}
            >
              ×
            </button>
          </span>
        ))}
        {(availableUsers.length > 0 || availableGroups.length > 0) && (
          <select
            className="customInput h-8 w-auto py-0 text-sm"
            value=""
            onChange={(e) => handleAdd(e.target.value)}
            disabled={disabled}
            aria-label={t("Legg til person eller gruppe", "Add person or group")}
          >
            <option value="">{t("+ Legg til person eller gruppe", "+ Add person or group")}</option>
            {availableUsers.length > 0 && (
              <optgroup label={t("Administratorer", "Admins")}>
                {availableUsers.map(([id, name]) => (
                  <option key={id} value={`user:${id}`}>
                    {name}
                  </option>
                ))}
              </optgroup>
            )}
            {availableGroups.length > 0 && (
              <optgroup label={t("Grupper", "Groups")}>
                {availableGroups.map(([id, name]) => (
                  <option key={id} value={`role:${id}`}>
                    {name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        )}
      </div>
      <p className="text-xs text-textColorThird">
        {t(
          "Bare de valgte ser påminnelsen på dashbordet. Når én markerer den som ferdig, er den ferdig for alle. Arkivlesere kan ikke velges.",
          "Only the chosen people see it on their dashboard. When one of them marks it done, it's done for everyone. Archive viewers can't be chosen.",
        )}
      </p>
    </div>
  );
}

function PeopleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}
