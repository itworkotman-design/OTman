"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { RichTextEditorField } from "@/app/_components/Dahsboard/RichTextEditorField";
import { TextView } from "@/app/_components/Dahsboard/archive/TextReadOnly";
import { isTextSectionEmpty } from "@/lib/docArchive/textSectionHtml";

export type TextPanelHandle = {
  // Takes the section's real id as a call-time argument — same reasoning as
  // TitlePanelHandle.flushPendingChanges (a pending section has no real id
  // until Save's first phase creates it).
  flushPendingChanges: (sectionId: string) => Promise<void>;
  // Anything typed? (Empty new sections are dropped — see emptySections.ts.)
  hasContent: () => boolean;
};

type TextPanelProps = {
  // `null` means a not-yet-created (pending) section — nothing to fetch yet.
  sectionId: string | null;
  locale: string;
  onDirtyChange?: (dirty: boolean) => void;
  // Header slot for the formatting toolbar (see ContentSectionCard).
  toolbarTarget?: HTMLElement | null;
  // Section closed in edit mode: stay mounted (keeps the staged text) but
  // draw the item-page look instead of the editor.
  previewing?: boolean;
};

// The "Text" content section — one large text area with the full formatting
// toolbar (bold/italic/underline, color, font size, alignment, lists, links),
// so a heading is just bigger/bolder text rather than a separate Title
// section. Replaced Title + Text fields in the picker. Layout is kept exactly
// as typed (RichTextEditorField's preserveLayout). Same deferred-save/
// dirty-snapshot shape as TitlePanel: nothing hits the network until the
// page-level Save button flushes it via flushPendingChanges.
export const TextPanel = forwardRef<TextPanelHandle, TextPanelProps>(function TextPanel(
  { sectionId, locale, onDirtyChange, toolbarTarget, previewing = false },
  ref,
) {
  const [text, setText] = useState("");
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    if (!sectionId) {
      setText("");
      setSavedSnapshot("");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const res = await fetch(`/api/archive/content-sections/${sectionId}/text`, {
        credentials: "include",
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.ok) {
        setText(body.text);
        setSavedSnapshot(body.text);
      } else {
        setError(body?.reason || "Failed to load text");
      }
    } catch {
      setError("Failed to load text");
    } finally {
      setLoading(false);
    }
  }

  // Same spurious-re-run / pending→real-id guard as TitlePanel — see its
  // comment for why the last-loaded id is tracked instead of trusting the
  // dependency array.
  const loadedForRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (loadedForRef.current === sectionId) return;
    const wasPending = loadedForRef.current === null;
    loadedForRef.current = sectionId;
    if (sectionId && wasPending) return;

    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId]);

  const dirty = savedSnapshot !== null && text !== savedSnapshot;

  useEffect(() => {
    onDirtyChange?.(dirty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);

  useImperativeHandle(ref, () => ({
    hasContent: () => !isTextSectionEmpty(text),
    async flushPendingChanges(resolvedSectionId: string) {
      if (!dirty) return;

      try {
        setError("");
        const res = await fetch(`/api/archive/content-sections/${resolvedSectionId}/text`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok || !body?.ok) {
          setError(body?.reason || "Failed to save text");
          return;
        }
        setSavedSnapshot(text);
      } catch {
        setError("Failed to save text");
      }
    },
  }));

  if (loading) {
    return <p className="text-sm text-textColorThird">{locale === "nb" ? "Laster..." : "Loading..."}</p>;
  }

  if (previewing) return <TextView text={text} />;

  return (
    <div>
      <RichTextEditorField
        value={text}
        onChange={setText}
        locale={locale}
        showItalic
        showUnderline
        showLink
        listMode="full"
        showFontSize
        livePreview
        boxed
        plainPaste
        preserveLayout
        toolbarTarget={toolbarTarget}
        placeholder={locale === "nb" ? "Klikk for å skrive..." : "Click to start writing..."}
      />
      {error && <p className="mt-2 text-sm font-medium text-red-600">{error}</p>}
    </div>
  );
});
