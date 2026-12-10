// Pure helpers for linking people in OtmanAccounting to their Archive item (lib/docArchive/people/link.ts): which items
// look like a person by name, and the email / fødselsnummer typed into an item's text fields before the link existed.

export type NameMatch = "exact" | "close";

/** Lower case, accents off (ā → a, ø stays ø), words only: "Jānis  Lagzdiņš" → ["janis", "lagzdins"]. */
export function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * How well an item's name fits a person's: "exact" when the words are the same (any order), "close" when every word
 * of the shorter name is in the longer one ("Elizabete Macoha" / "Elizabete Lenora Macoha"; a one-word name only when
 * it's 4+ letters, e.g. "Eduardo"). Null otherwise.
 */
export function matchName(personName: string, itemName: string): NameMatch | null {
  const a = nameWords(personName);
  const b = nameWords(itemName);
  if (a.length === 0 || b.length === 0) return null;
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size === setB.size && [...setA].every((w) => setB.has(w))) return "exact";
  const [shorter, longer] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  if (shorter.size === 1 && [...shorter][0].length < 4) return null;
  return [...shorter].every((w) => longer.has(w)) ? "close" : null;
}

/** The items whose name fits the person's, exact matches first. */
export function suggestItems<T extends { name: string }>(personName: string, items: T[]): (T & { match: NameMatch })[] {
  const found = items.flatMap((item) => {
    const match = matchName(personName, item.name);
    return match ? [{ ...item, match }] : [];
  });
  return found.sort((x, y) => (x.match === y.match ? 0 : x.match === "exact" ? -1 : 1));
}

/** Text without tags or entities, trimmed: labels and values are saved as editor HTML ("<p>Email</p>"). */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

const EMAIL_LABEL = /^(e-?post|e-?mail|mail)\b/i;
const NATIONAL_ID_LABEL = /^(fødselsnummer|fodselsnummer|personnummer|d-nummer|fnr)\b/i;

/** The email and fødselsnummer typed into an item's text fields, by label; the first of each that has a value. */
export function contactFromTextFields(fields: { label: string; value: string }[]): { email: string | null; nationalId: string | null } {
  let email: string | null = null;
  let nationalId: string | null = null;
  for (const field of fields) {
    const label = plainText(field.label);
    const value = plainText(field.value);
    if (!value) continue;
    if (!email && EMAIL_LABEL.test(label)) email = value;
    if (!nationalId && NATIONAL_ID_LABEL.test(label)) nationalId = value.replace(/[\s.\-]/g, "");
  }
  return { email, nationalId };
}
