"use client";

import { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { RichTextEditorField } from "@/app/_components/Dahsboard/RichTextEditorField";
import { sanitizeBlogHtml } from "@/lib/blog/sanitizeRichText";
import { TextFieldsView } from "@/app/_components/Dahsboard/archive/TextFieldsReadOnly";

function isEmptyHtml(html: string): boolean {
  return html.replace(/<[^>]*>/g, "").trim().length === 0;
}

export type ArchiveTextFieldRow = {
  id: string;
  label: string;
  value: string;
};

type PendingField = { tempId: string; label: string; value: string };
type PendingEdit = { label: string; value: string };

export type TextFieldsPanelHandle = {
  // Takes the section's real id as a call-time argument rather than reading
  // the `sectionId` prop, so ContentSectionList can flush a section that was
  // just created (a pending section has no real id until Save's first
  // phase creates it) without needing a prop update to land first — and
  // without ever changing this component's `key`, which would remount it
  // and lose any other staged state.
  flushPendingChanges: (sectionId: string) => Promise<void>;
  // Any non-empty field? (Empty new sections are dropped — emptySections.ts.)
  hasContent: () => boolean;
};

type TextFieldsPanelProps = {
  // `null` means this is a not-yet-created (pending) section — see
  // ContentSectionList's staging model. There is nothing to fetch yet, so
  // the panel behaves as pure local draft state until a real id exists.
  sectionId: string | null;
  locale: string;
  // Reported whenever staged state changes, so the page-level Save button
  // (ContentSectionList) knows to show up — mirrors website/BlogSectionList
  // .tsx's onDraftChange reporting pattern.
  onDirtyChange?: (dirty: boolean) => void;
  // Section closed in edit mode: stay mounted (keeps everything staged) but
  // draw the item-page look of the staged fields instead of the editor.
  previewing?: boolean;
};

// Multiple named text fields inside one Text-fields content section — the
// text-content counterpart to the Images/Files section types. Backed by
// ArchiveItemTextField, scoped to this one section instance (an item can
// have several Text-fields sections, each with its own independent field
// list — see the model's comment in schema.prisma).
//
// Adding, editing, AND deleting a field are all staged locally (no network
// call happens on the small inline buttons inside this panel) — matching the
// rest of the item settings page's deferred-save model. `flushPendingChanges`
// (exposed via ref) is what ContentSectionList's page-level Save button
// calls to actually persist everything staged here at once.
export const TextFieldsPanel = forwardRef<TextFieldsPanelHandle, TextFieldsPanelProps>(function TextFieldsPanel(
  { sectionId, locale, onDirtyChange, previewing = false },
  ref,
) {
  const [fields, setFields] = useState<ArchiveTextFieldRow[]>([]);
  // A brand-new (not yet saved) Text fields section starts with one empty
  // field already open for typing — no extra "Add text field" click.
  const [initialField] = useState<PendingField | null>(() =>
    sectionId === null ? { tempId: crypto.randomUUID(), label: "", value: "" } : null,
  );
  const [pendingFields, setPendingFields] = useState<PendingField[]>(() => (initialField ? [initialField] : []));
  // The unsaved field currently open in its editor. Its editor writes
  // straight into pendingFields, so the page's Save picks up whatever has
  // been typed even if "Done" was never clicked. `isNew` + `snapshot` decide
  // what Cancel does: drop a field that was just added, or restore the text
  // a re-opened one had.
  const [editingPending, setEditingPending] = useState<{ tempId: string; isNew: boolean; snapshot: PendingEdit } | null>(() =>
    initialField ? { tempId: initialField.tempId, isNew: true, snapshot: { label: "", value: "" } } : null,
  );
  const [pendingEdits, setPendingEdits] = useState<Record<string, PendingEdit>>({});
  const [pendingDeleteIds, setPendingDeleteIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editValue, setEditValue] = useState("");

  async function loadFields(idOverride?: string) {
    const targetId = idOverride ?? sectionId;
    if (!targetId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`/api/archive/content-sections/${targetId}/text-fields`, {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) setFields(data.fields ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadFields();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId]);

  useEffect(() => {
    onDirtyChange?.(pendingFields.length > 0 || Object.keys(pendingEdits).length > 0 || pendingDeleteIds.size > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFields, pendingEdits, pendingDeleteIds]);

  useImperativeHandle(ref, () => ({
    hasContent: () =>
      fields.some((field) => !pendingDeleteIds.has(field.id)) ||
      pendingFields.some((field) => !isEmptyHtml(field.label) || !isEmptyHtml(field.value)),
    async flushPendingChanges(resolvedSectionId: string) {
      if (pendingFields.length === 0 && Object.keys(pendingEdits).length === 0 && pendingDeleteIds.size === 0) return;

      // A field added but left completely empty isn't worth saving.
      for (const pending of pendingFields.filter((field) => !isEmptyHtml(field.label) || !isEmptyHtml(field.value))) {
        const res = await fetch(`/api/archive/content-sections/${resolvedSectionId}/text-fields`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ label: pending.label, value: pending.value }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          setError(data?.reason || "Failed to save text field");
          return;
        }
      }

      for (const [fieldId, edit] of Object.entries(pendingEdits)) {
        const res = await fetch(`/api/archive/text-fields/${fieldId}`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ label: edit.label, value: edit.value }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          setError(data?.reason || "Failed to save text field");
          return;
        }
      }

      for (const fieldId of pendingDeleteIds) {
        const res = await fetch(`/api/archive/text-fields/${fieldId}`, { method: "DELETE", credentials: "include" });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          setError(data?.reason || "Failed to delete text field");
          return;
        }
      }

      setPendingFields([]);
      setPendingEdits({});
      setPendingDeleteIds(new Set());
      await loadFields(resolvedSectionId);
    },
  }));

  // "+ Add text field": adds an empty unsaved field and opens it right away.
  function handleAddField() {
    const field: PendingField = { tempId: crypto.randomUUID(), label: "", value: "" };
    setPendingFields((prev) => [...prev, field]);
    setEditingPending({ tempId: field.tempId, isNew: true, snapshot: { label: "", value: "" } });
    setEditingId(null);
  }

  function updatePending(tempId: string, patch: Partial<PendingEdit>) {
    setPendingFields((prev) => prev.map((field) => (field.tempId === tempId ? { ...field, ...patch } : field)));
  }

  function startEditPending(field: PendingField) {
    setEditingPending({ tempId: field.tempId, isNew: false, snapshot: { label: field.label, value: field.value } });
    setEditingId(null);
  }

  // Cancel: a field that was just added disappears again; a re-opened one
  // goes back to the text it had before.
  function cancelEditPending() {
    if (!editingPending) return;
    if (editingPending.isNew) handleDiscardPending(editingPending.tempId);
    else updatePending(editingPending.tempId, editingPending.snapshot);
    setEditingPending(null);
  }

  function handleDiscardPending(tempId: string) {
    setPendingFields((prev) => prev.filter((f) => f.tempId !== tempId));
    setEditingPending((current) => (current?.tempId === tempId ? null : current));
  }

  function startEdit(field: ArchiveTextFieldRow) {
    const staged = pendingEdits[field.id];
    setEditingPending(null);
    setEditingId(field.id);
    setEditLabel(staged?.label ?? field.label);
    setEditValue(staged?.value ?? field.value);
    setError("");
  }

  // Staged locally only — nothing is sent to the server until the page-level
  // Save button flushes it via flushPendingChanges.
  function handleStageEdit(fieldId: string) {
    setPendingEdits((prev) => ({ ...prev, [fieldId]: { label: editLabel, value: editValue } }));
    setEditingId(null);
  }

  // Hides the field immediately (optimistic); the actual delete only
  // happens at Save time. Any staged edit for the same field is dropped
  // since it would just be deleted right after anyway.
  function handleStageDelete(fieldId: string) {
    setPendingDeleteIds((prev) => new Set(prev).add(fieldId));
    setPendingEdits((prev) => {
      const { [fieldId]: _removed, ...rest } = prev;
      return rest;
    });
    if (editingId === fieldId) setEditingId(null);
  }

  if (loading) {
    return <p className="text-sm text-textColorThird">{locale === "nb" ? "Laster..." : "Loading..."}</p>;
  }

  const visibleFields = fields.filter((field) => !pendingDeleteIds.has(field.id));

  if (previewing) {
    // What Save would produce: staged edits applied (including one still
    // open in its editor), plus new fields that aren't completely empty.
    const previewFields = [
      ...visibleFields.map((field) =>
        editingId === field.id
          ? { id: field.id, label: editLabel, value: editValue }
          : { id: field.id, label: pendingEdits[field.id]?.label ?? field.label, value: pendingEdits[field.id]?.value ?? field.value },
      ),
      ...pendingFields
        .filter((field) => !isEmptyHtml(field.label) || !isEmptyHtml(field.value))
        .map((field) => ({ id: field.tempId, label: field.label, value: field.value })),
    ];
    return <TextFieldsView fields={previewFields} locale={locale} />;
  }

  return (
    <div className="flex flex-col gap-3">
      {visibleFields.length > 0 || pendingFields.length > 0 ? (
        <div className="divide-y divide-lineSecondary overflow-hidden rounded-xl border border-lineSecondary">
          {visibleFields.map((field) => {
            const staged = pendingEdits[field.id];
            const displayLabel = staged?.label ?? field.label;
            const displayValue = staged?.value ?? field.value;

            return editingId === field.id ? (
              <FieldEditor
                key={field.id}
                locale={locale}
                label={editLabel}
                value={editValue}
                onLabelChange={setEditLabel}
                onValueChange={setEditValue}
                confirmLabel={locale === "nb" ? "Ferdig" : "Done"}
                onConfirm={() => handleStageEdit(field.id)}
                onCancel={() => setEditingId(null)}
              />
            ) : (
              <FieldRow
                key={field.id}
                locale={locale}
                label={displayLabel}
                value={displayValue}
                unsaved={Boolean(staged)}
                onEdit={() => startEdit(field)}
                onDelete={() => handleStageDelete(field.id)}
              />
            );
          })}

          {pendingFields.map((field) =>
            editingPending?.tempId === field.tempId ? (
              <FieldEditor
                key={field.tempId}
                locale={locale}
                label={field.label}
                value={field.value}
                onLabelChange={(label) => updatePending(field.tempId, { label })}
                onValueChange={(value) => updatePending(field.tempId, { value })}
                confirmLabel={locale === "nb" ? "Ferdig" : "Done"}
                onConfirm={() => setEditingPending(null)}
                onCancel={cancelEditPending}
              />
            ) : (
              <FieldRow
                key={field.tempId}
                locale={locale}
                label={field.label}
                value={field.value}
                unsaved
                onEdit={() => startEditPending(field)}
                onDelete={() => handleDiscardPending(field.tempId)}
                deleteLabel={locale === "nb" ? "Forkast" : "Discard"}
              />
            ),
          )}
        </div>
      ) : (
        <p className="text-sm text-textColorThird">{locale === "nb" ? "Ingen tekstfelt ennå" : "No text fields yet"}</p>
      )}

      <button
        type="button"
        className="flex w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-lineSecondary py-4 text-textColorThird transition-colors hover:border-logoblue hover:bg-linePrimary/40 hover:text-logoblue"
        onClick={handleAddField}
      >
        <span className="text-2xl font-light leading-none">+</span>
        <span className="text-sm font-medium">{locale === "nb" ? "Legg til tekstfelt" : "Add text field"}</span>
      </button>

      {error && <p className="text-sm font-medium text-red-600">{error}</p>}
    </div>
  );
});

const ICON_BUTTON_CLASS = "grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors";

// One text field as shown in the editor list: its (optional) title and text,
// with Edit / Delete icon buttons on the right. Unsaved rows get a light tint
// and an "Unsaved" chip.
function FieldRow({
  locale,
  label,
  value,
  unsaved,
  onEdit,
  onDelete,
  deleteLabel,
}: {
  locale: string;
  label: string;
  value: string;
  unsaved: boolean;
  onEdit?: () => void;
  onDelete: () => void;
  deleteLabel?: string;
}) {
  const nb = locale === "nb";
  return (
    <div className={`group/field flex items-start gap-3 px-4 py-3 transition-colors hover:bg-black/2 ${unsaved ? "bg-logoblue/3" : ""}`}>
      <div className="min-w-0 flex-1">
        {unsaved && (
          <span className="mb-1 inline-block rounded-full bg-logoblue/10 px-2 py-0.5 text-xs font-normal text-logoblue">
            {nb ? "Ikke lagret" : "Unsaved"}
          </span>
        )}
        {/* Block-level (not a flex item) so the title's own text-align
            (center/right) has the full width to align within. */}
        {!isEmptyHtml(label) && (
          <div
            className="rich-text-content prose max-w-none font-semibold text-textcolor [&_p]:m-0"
            dangerouslySetInnerHTML={{ __html: sanitizeBlogHtml(label) }}
          />
        )}
        {isEmptyHtml(value) ? (
          <p className="text-sm italic text-textColorThird">{nb ? "Tom" : "Empty"}</p>
        ) : (
          <div
            className="rich-text-content prose mt-0.5 max-w-none text-sm text-textColorSecond [&_p]:m-0"
            dangerouslySetInnerHTML={{ __html: sanitizeBlogHtml(value) }}
          />
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1 opacity-60 transition-opacity group-hover/field:opacity-100 [@media(hover:none)]:opacity-100">
        {onEdit && (
          <button
            type="button"
            className={`${ICON_BUTTON_CLASS} text-logoblue hover:bg-logoblue/10`}
            onClick={onEdit}
            aria-label={nb ? "Rediger" : "Edit"}
            title={nb ? "Rediger" : "Edit"}
          >
            <PencilGlyph />
          </button>
        )}
        <button
          type="button"
          className={`${ICON_BUTTON_CLASS} text-textColorThird hover:bg-red-50 hover:text-red-600`}
          onClick={onDelete}
          aria-label={deleteLabel ?? (nb ? "Slett" : "Delete")}
          title={deleteLabel ?? (nb ? "Slett" : "Delete")}
        >
          <TrashGlyph />
        </button>
      </div>
    </div>
  );
}

// Title + text editors for adding or editing a field, with Cancel and the
// confirm button right-aligned. Changes here are staged — the page's Save
// bar is what actually saves.
function FieldEditor({
  locale,
  label,
  value,
  onLabelChange,
  onValueChange,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  locale: string;
  label: string;
  value: string;
  onLabelChange: (html: string) => void;
  onValueChange: (html: string) => void;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const nb = locale === "nb";
  // Each editor's formatting toolbar renders into its slot on the same row
  // as its "Title" / "Text" label (label left, buttons right of it).
  const [titleToolbar, setTitleToolbar] = useState<HTMLDivElement | null>(null);
  const [textToolbar, setTextToolbar] = useState<HTMLDivElement | null>(null);
  return (
    <div className="flex flex-col gap-3 bg-logoblue/3 px-4 py-3">
      <div>
        <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="w-12 shrink-0 text-xs font-semibold uppercase tracking-wide text-textColorThird">{nb ? "Tittel" : "Title"}</p>
          <div ref={setTitleToolbar} className="flex min-w-0 items-center" />
        </div>
        <RichTextEditorField
          value={label}
          onChange={onLabelChange}
          locale={locale}
          showItalic
          livePreview
          boxed
          plainPaste
          toolbarTarget={titleToolbar}
          placeholder={nb ? "Valgfri tittel..." : "Optional title..."}
        />
      </div>
      <div>
        <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="w-12 shrink-0 text-xs font-semibold uppercase tracking-wide text-textColorThird">{nb ? "Tekst" : "Text"}</p>
          <div ref={setTextToolbar} className="flex min-w-0 items-center" />
        </div>
        <RichTextEditorField
          value={value}
          onChange={onValueChange}
          locale={locale}
          showLink
          listMode="bullet"
          showFontSize
          boxed
          plainPaste
          toolbarTarget={textToolbar}
          placeholder={nb ? "Klikk for å legge til tekst..." : "Click to add text..."}
        />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="customButtonDefault" onClick={onCancel}>
          {nb ? "Avbryt" : "Cancel"}
        </button>
        <button type="button" className="customButtonEnabled" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

function PencilGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20h4l10.5-10.5a2.12 2.12 0 0 0-3-3L5 17v3z" />
      <path d="m13.5 7.5 3 3" />
    </svg>
  );
}

function TrashGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
    </svg>
  );
}
