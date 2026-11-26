import { describe, expect, it } from "vitest";
import { describeReminderSchedule, formatReminderDate } from "./reminderSummary";

describe("formatReminderDate", () => {
  it("formats a YYYY-MM-DD key without timezone shifts", () => {
    expect(formatReminderDate("2027-01-05", "en")).toBe("5 Jan 2027");
    expect(formatReminderDate("2027-01-05", "nb")).toBe("5. jan. 2027");
  });
});

describe("describeReminderSchedule", () => {
  it("once", () => {
    expect(describeReminderSchedule({ recurrenceType: null, recurrenceConfig: null, onceDate: "2027-01-15" }, "en")).toBe("Once on 15 Jan 2027");
    expect(describeReminderSchedule({ recurrenceType: null, recurrenceConfig: null, onceDate: "2027-01-15" }, "nb")).toBe("Én gang, 15. jan. 2027");
  });

  it("weekly lists the days Monday first", () => {
    expect(describeReminderSchedule({ recurrenceType: "WEEKLY", recurrenceConfig: { weekdays: [4, 1] }, onceDate: null }, "en")).toBe(
      "Every Monday and Thursday",
    );
    expect(describeReminderSchedule({ recurrenceType: "WEEKLY", recurrenceConfig: { weekdays: [0, 1, 3] }, onceDate: null }, "nb")).toBe(
      "Hver mandag, onsdag og søndag",
    );
  });

  it("monthly uses ordinals (and accepts the legacy single-number shape)", () => {
    expect(describeReminderSchedule({ recurrenceType: "MONTHLY", recurrenceConfig: { dayOfMonth: [1, 15] }, onceDate: null }, "en")).toBe(
      "Monthly on the 1st and 15th",
    );
    expect(describeReminderSchedule({ recurrenceType: "MONTHLY", recurrenceConfig: { dayOfMonth: 22 }, onceDate: null }, "en")).toBe(
      "Monthly on the 22nd",
    );
    expect(describeReminderSchedule({ recurrenceType: "MONTHLY", recurrenceConfig: { dayOfMonth: [3, 11] }, onceDate: null }, "nb")).toBe(
      "Månedlig den 3. og 11.",
    );
  });

  it("custom dates: the date when there's one, else a count", () => {
    expect(describeReminderSchedule({ recurrenceType: "CUSTOM_DATES", recurrenceConfig: { dates: ["2027-02-01"] }, onceDate: null }, "en")).toBe(
      "On 1 Feb 2027",
    );
    expect(
      describeReminderSchedule({ recurrenceType: "CUSTOM_DATES", recurrenceConfig: { dates: ["2027-02-01", "2027-03-01"] }, onceDate: null }, "nb"),
    ).toBe("På 2 datoer");
  });
});
