import { describe, expect, it } from "vitest";
import {
  entityDueDate,
  isOccurrenceStillValid,
  isReminderVisibleTo,
  legacyRemindersFor,
  reminderNextDate,
  reminderOccurrenceDates,
  validateReminderInput,
} from "./reminderSchedule";

// 2026-11-26 is a Thursday (JS getDay() === 4).
const TODAY = "2026-11-26";

const once = (onceDate: string, completed = false) => ({
  recurrenceType: null,
  recurrenceConfig: null,
  onceDate,
  completedAt: completed ? new Date("2026-11-20T10:00:00Z") : null,
});
const weekly = (weekdays: number[]) => ({
  recurrenceType: "WEEKLY" as const,
  recurrenceConfig: { weekdays },
  onceDate: null,
  completedAt: null,
});

describe("validateReminderInput", () => {
  it("accepts a once reminder with a date and trims the description", () => {
    expect(validateReminderInput({ description: "  Renew  ", recurrenceType: null, onceDate: "2027-01-15" })).toEqual({
      ok: true,
      value: { description: "Renew", recurrenceType: null, recurrenceConfig: null, onceDate: "2027-01-15", recipientUserIds: [], recipientRoleIds: [] },
    });
  });

  it("a once reminder needs a valid date", () => {
    expect(validateReminderInput({ description: "", recurrenceType: null, onceDate: null })).toEqual({ ok: false, reason: "MISSING_DATE" });
    expect(validateReminderInput({ description: "", recurrenceType: null, onceDate: "2027-02-31" })).toEqual({ ok: false, reason: "MISSING_DATE" });
  });

  it("accepts a valid recurrence and drops onceDate", () => {
    expect(validateReminderInput({ description: "Check", recurrenceType: "WEEKLY", recurrenceConfig: { weekdays: [1] }, onceDate: "2027-01-01" })).toEqual({
      ok: true,
      value: { description: "Check", recurrenceType: "WEEKLY", recurrenceConfig: { weekdays: [1] }, onceDate: null, recipientUserIds: [], recipientRoleIds: [] },
    });
  });

  it("rejects an invalid recurrence config or type", () => {
    expect(validateReminderInput({ description: "", recurrenceType: "WEEKLY", recurrenceConfig: { weekdays: [] } })).toEqual({
      ok: false,
      reason: "INVALID_RECURRENCE_CONFIG",
    });
    expect(validateReminderInput({ description: "", recurrenceType: "YEARLY", recurrenceConfig: {} })).toEqual({ ok: false, reason: "INVALID_INPUT" });
  });

  it("rejects a non-string or too long description", () => {
    expect(validateReminderInput({ description: 5, recurrenceType: null, onceDate: "2027-01-15" })).toEqual({ ok: false, reason: "INVALID_INPUT" });
    expect(validateReminderInput({ description: "x".repeat(501), recurrenceType: null, onceDate: "2027-01-15" })).toEqual({
      ok: false,
      reason: "INVALID_INPUT",
    });
    expect(validateReminderInput(null)).toEqual({ ok: false, reason: "INVALID_INPUT" });
  });
});

describe("reminderOccurrenceDates", () => {
  it("a recurring reminder yields every match from 14 days back to 7 days ahead", () => {
    // Thursdays in [2026-11-12, 2026-12-03]
    expect(reminderOccurrenceDates(weekly([4]), TODAY)).toEqual(["2026-11-12", "2026-11-19", "2026-11-26", "2026-12-03"]);
  });

  it("a once reminder yields its date once it's within 7 days (or overdue, however long ago)", () => {
    expect(reminderOccurrenceDates(once("2026-12-03"), TODAY)).toEqual(["2026-12-03"]);
    expect(reminderOccurrenceDates(once("2026-12-04"), TODAY)).toEqual([]);
    expect(reminderOccurrenceDates(once("2025-01-01"), TODAY)).toEqual(["2025-01-01"]);
  });

  it("a completed once reminder yields nothing", () => {
    expect(reminderOccurrenceDates(once("2026-11-20", true), TODAY)).toEqual([]);
  });
});

describe("isOccurrenceStillValid", () => {
  it("recurring: only dates that still match the rule", () => {
    expect(isOccurrenceStillValid(weekly([4]), "2026-11-26")).toBe(true);
    expect(isOccurrenceStillValid(weekly([1]), "2026-11-26")).toBe(false);
  });

  it("once: only its own date, and only while not completed", () => {
    expect(isOccurrenceStillValid(once("2026-11-26"), "2026-11-26")).toBe(true);
    expect(isOccurrenceStillValid(once("2026-11-27"), "2026-11-26")).toBe(false);
    expect(isOccurrenceStillValid(once("2026-11-26", true), "2026-11-26")).toBe(false);
  });
});

describe("reminderNextDate", () => {
  it("open occurrences win (earliest, so a missed one makes it overdue)", () => {
    expect(reminderNextDate(weekly([4]), ["2026-11-26", "2026-11-19"], TODAY)).toBe("2026-11-19");
  });

  it("recurring with nothing open: the next match after today", () => {
    expect(reminderNextDate(weekly([4]), [], TODAY)).toBe("2026-12-03");
  });

  it("once: its date until completed", () => {
    expect(reminderNextDate(once("2027-01-15"), [], TODAY)).toBe("2027-01-15");
    expect(reminderNextDate(once("2026-11-20", true), [], TODAY)).toBeNull();
  });
});

describe("entityDueDate", () => {
  it("is the earliest of the reminders' next dates", () => {
    expect(entityDueDate(["2027-01-15", null, "2026-12-03"])).toBe("2026-12-03");
    expect(entityDueDate([null])).toBeNull();
    expect(entityDueDate([])).toBeNull();
  });
});

describe("legacyRemindersFor", () => {
  it("turns a one-time due date (with its note description) into a once reminder", () => {
    expect(legacyRemindersFor({ dueDate: "2027-01-15", expiresDate: null, hasRecurringNote: false, noteDescription: "Renew" })).toEqual([
      { description: "Renew", recurrenceType: null, recurrenceConfig: null, onceDate: "2027-01-15", recipientUserIds: [], recipientRoleIds: [] },
    ]);
  });

  it("skips the due date of a recurring reminder (already migrated, its dueAt just rolls)", () => {
    expect(legacyRemindersFor({ dueDate: "2027-01-15", expiresDate: null, hasRecurringNote: true, noteDescription: "x" })).toEqual([]);
  });

  it("turns an expiry date into a once reminder", () => {
    expect(legacyRemindersFor({ dueDate: null, expiresDate: "2027-03-01", hasRecurringNote: false, noteDescription: null })).toEqual([
      { description: "Utløper", recurrenceType: null, recurrenceConfig: null, onceDate: "2027-03-01", recipientUserIds: [], recipientRoleIds: [] },
    ]);
  });
});

describe("isReminderVisibleTo", () => {
  it("no recipients: every archive admin sees it", () => {
    expect(isReminderVisibleTo({ recipientUserIds: [], recipientRoleIds: [] }, "u1", [])).toBe(true);
  });

  it("addressed: only the chosen people, directly or through a group", () => {
    const reminder = { recipientUserIds: ["u1"], recipientRoleIds: ["g1"] };
    expect(isReminderVisibleTo(reminder, "u1", [])).toBe(true);
    expect(isReminderVisibleTo(reminder, "u2", ["g1"])).toBe(true);
    expect(isReminderVisibleTo(reminder, "u3", ["g2"])).toBe(false);
  });
});

describe("validateReminderInput recipients", () => {
  it("defaults to none and dedupes", () => {
    const result = validateReminderInput({ description: "", recurrenceType: null, onceDate: "2027-01-15", recipientUserIds: ["a", "a", "b"], recipientRoleIds: ["g"] });
    expect(result.ok && result.value.recipientUserIds).toEqual(["a", "b"]);
    expect(result.ok && result.value.recipientRoleIds).toEqual(["g"]);
    const bare = validateReminderInput({ description: "", recurrenceType: null, onceDate: "2027-01-15" });
    expect(bare.ok && [bare.value.recipientUserIds, bare.value.recipientRoleIds]).toEqual([[], []]);
  });

  it("rejects non-string ids", () => {
    expect(validateReminderInput({ description: "", recurrenceType: null, onceDate: "2027-01-15", recipientUserIds: [1] })).toEqual({
      ok: false,
      reason: "INVALID_INPUT",
    });
  });
});
