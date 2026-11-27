import type { RecurrenceType } from "@prisma/client";
import { addDaysIso, compareIsoDate, parseIsoDate } from "@/lib/dates/isoDate";
import { findNextRecurrenceDate, isRecurrenceConfigValid, matchesRecurrence } from "@/lib/orders/recurringOrders/occurrenceDates";

// Pure scheduling rules for archive reminders (ArchiveReminder rows, many
// per folder/item). A reminder is either "once" (recurrenceType null +
// onceDate) or repeating (recurrenceType + recurrenceConfig, the same shape
// Scheduler Orders use — matchesRecurrence/findNextRecurrenceDate are reused
// as-is). Everything with I/O lives in lib/docArchive/reminders.ts.

// How far back missed dates of a repeating reminder are still generated, and
// how far ahead upcoming ones show on the dashboard.
export const OVERDUE_LOOKBACK_DAYS = 14;
export const UPCOMING_WINDOW_DAYS = 7;
export const SNOOZE_DAYS = 7;
export const MAX_DESCRIPTION_LENGTH = 500;

const RECURRENCE_TYPES: RecurrenceType[] = ["WEEKLY", "MONTHLY", "CUSTOM_DATES"];

// Description used for reminders converted from an old expiry date.
export const LEGACY_EXPIRY_DESCRIPTION = "Utløper";
const NO_RECIPIENTS = { recipientUserIds: [] as string[], recipientRoleIds: [] as string[] };

export type ReminderRule = {
  recurrenceType: RecurrenceType | null;
  recurrenceConfig: unknown;
  onceDate: string | null;
  completedAt: Date | string | null;
};

export type ReminderInput = {
  description: string;
  recurrenceType: RecurrenceType | null;
  recurrenceConfig: unknown;
  onceDate: string | null;
  // Who sees it on the dashboard: these archive admins plus the members of
  // these archive groups. Both empty = every archive admin.
  recipientUserIds: string[];
  recipientRoleIds: string[];
};

export const MAX_RECIPIENTS = 100;

export type ReminderRecipients = { recipientUserIds: string[]; recipientRoleIds: string[] };

// Whether a reminder belongs on this admin's dashboard list. Done/snooze is
// shared, so whoever acts on it clears it for every recipient.
export function isReminderVisibleTo(reminder: ReminderRecipients, userId: string, userRoleIds: string[]): boolean {
  if (reminder.recipientUserIds.length === 0 && reminder.recipientRoleIds.length === 0) return true;
  return reminder.recipientUserIds.includes(userId) || reminder.recipientRoleIds.some((roleId) => userRoleIds.includes(roleId));
}

function parseIdList(value: unknown): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_RECIPIENTS || !value.every((id) => typeof id === "string" && id.length > 0)) return null;
  return [...new Set(value as string[])];
}

export type ReminderInputResult =
  | { ok: true; value: ReminderInput }
  | { ok: false; reason: "INVALID_INPUT" | "MISSING_DATE" | "INVALID_RECURRENCE_CONFIG" };

export function validateReminderInput(body: unknown): ReminderInputResult {
  if (!body || typeof body !== "object") return { ok: false, reason: "INVALID_INPUT" };
  const { description = "", recurrenceType = null, recurrenceConfig = null, onceDate = null } = body as Record<string, unknown>;

  if (typeof description !== "string" || description.trim().length > MAX_DESCRIPTION_LENGTH) {
    return { ok: false, reason: "INVALID_INPUT" };
  }
  const trimmed = description.trim();
  const record = body as Record<string, unknown>;
  const recipientUserIds = parseIdList(record.recipientUserIds);
  const recipientRoleIds = parseIdList(record.recipientRoleIds);
  if (!recipientUserIds || !recipientRoleIds) return { ok: false, reason: "INVALID_INPUT" };
  const recipients = { recipientUserIds, recipientRoleIds };

  if (recurrenceType === null) {
    if (typeof onceDate !== "string" || !parseIsoDate(onceDate)) return { ok: false, reason: "MISSING_DATE" };
    return { ok: true, value: { description: trimmed, recurrenceType: null, recurrenceConfig: null, onceDate, ...recipients } };
  }

  if (typeof recurrenceType !== "string" || !RECURRENCE_TYPES.includes(recurrenceType as RecurrenceType)) {
    return { ok: false, reason: "INVALID_INPUT" };
  }
  const type = recurrenceType as RecurrenceType;
  if (!isRecurrenceConfigValid(type, recurrenceConfig)) return { ok: false, reason: "INVALID_RECURRENCE_CONFIG" };
  return { ok: true, value: { description: trimmed, recurrenceType: type, recurrenceConfig, onceDate: null, ...recipients } };
}

// The occurrence dates that should exist for a reminder as of `today`.
// Repeating: every match in [today - OVERDUE_LOOKBACK_DAYS, today +
// UPCOMING_WINDOW_DAYS]. Once: its date as soon as it's within the upcoming
// window — however long overdue, since it only ever has the one date.
export function reminderOccurrenceDates(rule: ReminderRule, today: string): string[] {
  const windowEnd = addDaysIso(today, UPCOMING_WINDOW_DAYS);

  if (!rule.recurrenceType) {
    if (rule.completedAt || !rule.onceDate) return [];
    return compareIsoDate(rule.onceDate, windowEnd) <= 0 ? [rule.onceDate] : [];
  }

  const dates: string[] = [];
  for (let cursor = addDaysIso(today, -OVERDUE_LOOKBACK_DAYS); compareIsoDate(cursor, windowEnd) <= 0; cursor = addDaysIso(cursor, 1)) {
    if (matchesRecurrence(cursor, rule.recurrenceType, rule.recurrenceConfig)) dates.push(cursor);
  }
  return dates;
}

// Whether an existing open (pending/snoozed) occurrence still belongs to the
// reminder after it was edited — stale ones are removed.
export function isOccurrenceStillValid(rule: ReminderRule, occurrenceDate: string): boolean {
  if (!rule.recurrenceType) return !rule.completedAt && rule.onceDate === occurrenceDate;
  return matchesRecurrence(occurrenceDate, rule.recurrenceType, rule.recurrenceConfig);
}

// The date this reminder next needs attention. `openOccurrenceDates` are the
// effective dates (snoozedUntil for snoozed rows) of its open occurrences;
// the earliest wins, so a missed date keeps the entity overdue until it's
// marked done. With nothing open, a repeating reminder points at its next
// match after today (today's own occurrence always exists once generated,
// open or done), and a once reminder at its date until it's completed.
export function reminderNextDate(rule: ReminderRule, openOccurrenceDates: string[], today: string): string | null {
  if (openOccurrenceDates.length > 0) return [...openOccurrenceDates].sort(compareIsoDate)[0];
  if (!rule.recurrenceType) return rule.completedAt ? null : rule.onceDate;
  return findNextRecurrenceDate(rule.recurrenceType, rule.recurrenceConfig, addDaysIso(today, 1));
}

// The folder/item's own dueAt (drives the archive's Overdue / Due soon
// badges and search filters): the earliest of its reminders' next dates.
export function entityDueDate(nextDates: (string | null)[]): string | null {
  const dates = nextDates.filter((date): date is string => date !== null);
  return dates.length > 0 ? dates.sort(compareIsoDate)[0] : null;
}

// One-time migration of the pre-ArchiveReminder fields that live in the
// archive DB (so plain SQL can't move them): a one-time due date becomes a
// once reminder (with its old note description), and an expiry date
// becomes a once reminder too (expiry was folded into reminders). A
// recurring note's dueAt is skipped — the SQL migration already turned the
// note into a repeating reminder, and its dueAt was just the rolling date.
export function legacyRemindersFor(input: {
  dueDate: string | null;
  expiresDate: string | null;
  hasRecurringNote: boolean;
  noteDescription: string | null;
}): ReminderInput[] {
  const reminders: ReminderInput[] = [];
  if (input.dueDate && !input.hasRecurringNote) {
    reminders.push({ description: input.noteDescription ?? "", recurrenceType: null, recurrenceConfig: null, onceDate: input.dueDate, ...NO_RECIPIENTS });
  }
  if (input.expiresDate) {
    reminders.push({ description: LEGACY_EXPIRY_DESCRIPTION, recurrenceType: null, recurrenceConfig: null, onceDate: input.expiresDate, ...NO_RECIPIENTS });
  }
  return reminders;
}
