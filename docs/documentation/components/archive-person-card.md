# Archive Person card

Sources: `app/_components/Dahsboard/archive/PersonCard.tsx`, `app/_components/Dahsboard/archive/personCardFields.ts`

On a linked person's item page (`ItemView`, above the content sections). Nothing shows on an item without a person. Details come live from Accounting (`api/archive-item-person.md`).

- `PersonCard` — read-only boxes the size of inputs. Archive admins get **Edit**; in edit mode the header shows **Done** (nothing changed) or **Cancel** + **Save**, and Enter saves. **Show** reveals the masked fødselsnummer (admins), which then becomes editable. Errors in a red box above the fields; "Saved" toast. When the card renamed / moved the item, it tells the explorer tree, and goes to the item's new address after a move.
- `personCardFields(person, locale)` — the fields shown: name, type, email, phone; fødselsnummer (employees) or org number + invoice email (partners); paid through and last working day only when set; status (Stopped working / Not available with its period / Available).
- `draftOf(person)`, `changedDetails(person, draft, { nationalIdShown })` — the edit draft, and what Save sends (changed fields only, `""` as null, the fødselsnummer only once shown).
