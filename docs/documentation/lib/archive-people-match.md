# Archive people: matching

Source: `lib/docArchive/people/match.ts`

Pure helpers for linking people in OtmanAccounting to their Archive item (`archive-people-link.md`).

- `nameWords(name)` — lower-case words without accents (`"Jānis Lagzdiņš"` → `["janis", "lagzdins"]`).
- `matchName(personName, itemName)` — `"exact"` (same words, any order), `"close"` (every word of the shorter name is in the longer one; a one-word name only with 4+ letters) or null.
- `suggestItems(personName, items)` — the items that match, exact ones first, each with its `match`.
- `plainText(html)` — editor HTML as plain text (text field labels and values are saved as `<p>…</p>`).
- `contactFromTextFields(fields)` — `{ email, nationalId }` from text fields labelled Email / E-post / Mail and Fødselsnummer / Personnummer / D-nummer / Fnr; the first with a value of each; the number without spaces, dots or dashes.
