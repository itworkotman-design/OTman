import type { RecurrenceType } from "@prisma/client";

// Human-readable text for a reminder's schedule ("Every Monday and
// Thursday", "Once on 15 Jan 2027") — used by the reminder cards in
// ReminderSettingsPanel. Pure; dates are "YYYY-MM-DD" keys and are formatted
// by hand so there's no timezone shift or ICU difference between server and
// browser.

const MONTHS: Record<"en" | "nb", string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  nb: ["jan.", "feb.", "mar.", "apr.", "mai", "jun.", "jul.", "aug.", "sep.", "okt.", "nov.", "des."],
};

// Indexed by JS getDay() (0 = Sunday).
const WEEKDAYS: Record<"en" | "nb", string[]> = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  nb: ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"],
};

const lang = (locale: string): "en" | "nb" => (locale === "nb" ? "nb" : "en");

export function formatReminderDate(iso: string, locale: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  const l = lang(locale);
  return l === "nb" ? `${day}. ${MONTHS.nb[month - 1]} ${year}` : `${day} ${MONTHS.en[month - 1]} ${year}`;
}

function joinList(parts: string[], locale: string): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} ${lang(locale) === "nb" ? "og" : "and"} ${parts[parts.length - 1]}`;
}

function ordinal(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  return `${day}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] ?? "th"}`;
}

export function describeReminderSchedule(
  reminder: { recurrenceType: RecurrenceType | null; recurrenceConfig: unknown; onceDate: string | null },
  locale: string,
): string {
  const l = lang(locale);
  const config = (reminder.recurrenceConfig ?? {}) as Record<string, unknown>;

  if (!reminder.recurrenceType) {
    const date = reminder.onceDate ? formatReminderDate(reminder.onceDate, locale) : "";
    return l === "nb" ? `Én gang, ${date}` : `Once on ${date}`;
  }

  if (reminder.recurrenceType === "WEEKLY") {
    const days = (Array.isArray(config.weekdays) ? (config.weekdays as number[]) : [])
      .slice()
      // Monday first: Sunday (0) sorts last.
      .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
      .map((d) => WEEKDAYS[l][d]);
    return `${l === "nb" ? "Hver" : "Every"} ${joinList(days, locale)}`;
  }

  if (reminder.recurrenceType === "MONTHLY") {
    const raw = config.dayOfMonth;
    const days = (Array.isArray(raw) ? (raw as number[]) : typeof raw === "number" ? [raw] : []).slice().sort((a, b) => a - b);
    return l === "nb"
      ? `Månedlig den ${joinList(days.map((d) => `${d}.`), locale)}`
      : `Monthly on the ${joinList(days.map(ordinal), locale)}`;
  }

  const dates = Array.isArray(config.dates) ? (config.dates as string[]) : [];
  if (dates.length === 1) return `${l === "nb" ? "Den" : "On"} ${formatReminderDate(dates[0], locale)}`;
  return l === "nb" ? `På ${dates.length} datoer` : `On ${dates.length} dates`;
}
