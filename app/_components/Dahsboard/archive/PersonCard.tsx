"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AccountingPerson } from "@/lib/integrations/accounting/peopleClient";
import { notifyArchiveContentsChanged } from "@/app/_components/Dahsboard/archive/explorer/ArchiveExplorerContext";
import { SaveToast } from "@/app/_components/Dahsboard/archive/SaveToast";
import { changedDetails, draftOf, personCardFields, type EditableKey, type PersonDraft } from "./personCardFields";

type CardAnswer = { person: AccountingPerson; nationalIdMasked: boolean; itemChanged: boolean; itemPath: string | null };

// The Person card on a person's Archive item (ArchivePersonLink): their details from the accounting app, read and saved
// there live (GET/PATCH /api/archive/items/:id/person), so a change on either side shows on the other. Nothing shows on
// an item without a person. Archive admins get Edit (Save / Cancel in the card's header, applied on Save only) and Show
// for the masked fødselsnummer, which then becomes editable. Read-only values sit in boxes the size of the inputs, so
// Edit moves nothing.
export function PersonCard({
  itemId,
  folderId,
  locale,
  onItemChanged,
}: {
  itemId: string;
  folderId: string;
  locale: string;
  /** The card renamed / moved the item to fit the person: load it again. */
  onItemChanged: () => void;
}) {
  const nb = locale === "nb";
  const router = useRouter();
  const [card, setCard] = useState<CardAnswer | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [problem, setProblem] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PersonDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toastKey, setToastKey] = useState(0);

  function afterItemChange(answer: CardAnswer) {
    if (!answer.itemChanged) return;
    notifyArchiveContentsChanged([itemId, folderId]);
    if (answer.itemPath) router.replace(answer.itemPath);
    else onItemChanged();
  }

  async function load(reveal = false) {
    const res = await fetch(`/api/archive/items/${itemId}/person${reveal ? "?reveal=1" : ""}`, { credentials: "include", cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setProblem(data?.message || (nb ? "Personopplysningene kunne ikke hentes fra regnskap." : "The person's details couldn't be loaded from Accounting."));
      return null;
    }
    setProblem("");
    setCanEdit(!!data.canEdit);
    setCard(data.card);
    if (data.card) afterItemChange(data.card);
    return data.card as CardAnswer | null;
  }

  useEffect(() => {
    setCard(null);
    setEditing(false);
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  if (problem) {
    return <p className="mb-10 text-sm text-amber-700">{problem}</p>;
  }
  if (!card) return null;

  const person = card.person;
  const fields = personCardFields(person, locale);
  const nationalIdShown = !card.nationalIdMasked;
  const change = draft ? changedDetails(person, draft, { nationalIdShown }) : {};
  const dirty = Object.keys(change).length > 0;

  async function show() {
    const answer = await load(true);
    if (answer && draft) setDraft({ ...draft, nationalId: answer.person.nationalId ?? "" });
  }

  function startEdit() {
    setDraft(draftOf(person));
    setError("");
    setEditing(true);
  }

  function stopEdit() {
    setEditing(false);
    setDraft(null);
    setError("");
  }

  async function save() {
    if (!dirty) return stopEdit();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/archive/items/${itemId}/person`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError(data?.message || (nb ? "Kunne ikke lagre." : "Couldn't save."));
        return;
      }
      setCard(data.card);
      stopEdit();
      setToastKey((k) => k + 1);
      afterItemChange(data.card);
    } finally {
      setSaving(false);
    }
  }

  const boxClass = "customInput box-border flex h-[38px] items-center truncate bg-black/[0.02] text-sm text-textcolor";

  return (
    <section className="mb-12 w-full">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-textcolor">{nb ? "Person" : "Person"}</h2>
        {canEdit &&
          (editing ? (
            <div className="flex items-center gap-2">
              {dirty && (
                <button type="button" className="customButtonDefault" onClick={stopEdit} disabled={saving}>
                  {nb ? "Avbryt" : "Cancel"}
                </button>
              )}
              <button type="button" className="customButtonEnabled min-w-24" onClick={() => void save()} disabled={saving}>
                {saving ? (nb ? "Lagrer..." : "Saving...") : dirty ? (nb ? "Lagre" : "Save") : nb ? "Ferdig" : "Done"}
              </button>
            </div>
          ) : (
            <button type="button" className="customButtonDefault" onClick={startEdit}>
              {nb ? "Rediger" : "Edit"}
            </button>
          ))}
      </div>

      {error && <div className="customContainer mb-4 border-red-200! bg-red-50 px-4 py-3 text-sm font-medium text-red-600">{error}</div>}

      <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((f) => {
          const isNationalId = f.key === "nationalId";
          const input = editing && draft && f.editable && (!isNationalId || nationalIdShown);
          return (
            <div key={f.key} className="flex min-w-0 flex-col gap-1 text-sm">
              <span className="flex items-center justify-between gap-2 text-textColorSecond">
                {f.label}
                {isNationalId && canEdit && card.nationalIdMasked && (
                  <button type="button" className="text-logoblue hover:underline" onClick={() => void show()}>
                    {nb ? "Vis" : "Show"}
                  </button>
                )}
              </span>
              {input ? (
                <input
                  aria-label={f.label}
                  className="customInput h-[38px] w-full text-base text-textcolor md:text-sm"
                  value={draft[f.key as EditableKey]}
                  onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void save();
                  }}
                />
              ) : (
                <div className={boxClass} title={f.value}>
                  {f.value || " "}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {toastKey > 0 && <SaveToast key={toastKey} message={nb ? "Lagret" : "Saved"} onDismiss={() => setToastKey(0)} />}
    </section>
  );
}
