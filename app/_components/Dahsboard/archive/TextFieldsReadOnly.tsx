"use client";

import { useEffect, useState } from "react";
import { sanitizeBlogHtml } from "@/lib/blog/sanitizeRichText";
import type { ArchiveTextFieldRow } from "@/app/_components/Dahsboard/archive/TextFieldsPanel";

function isEmptyHtml(html: string): boolean {
  return html.replace(/<[^>]*>/g, "").trim().length === 0;
}

type Props = {
  sectionId: string;
  locale: string;
};

// Read-only counterpart to TextFieldsPanel — the item view page (ItemView)
// only ever browses, never edits (all mutation lives on the settings page),
// so this skips every add/edit/delete affordance and just renders each
// field's label + sanitized HTML value.
export function TextFieldsReadOnly({ sectionId, locale }: Props) {
  const [fields, setFields] = useState<ArchiveTextFieldRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      const res = await fetch(`/api/archive/content-sections/${sectionId}/text-fields`, {
        credentials: "include",
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!cancelled && res.ok && data?.ok) setFields(data.fields ?? []);
      if (!cancelled) setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [sectionId]);

  if (loading) {
    return (
      <div className="flex h-32 w-full animate-pulse items-center justify-center rounded-[20px] bg-gray-300">
        <span className="text-sm font-medium text-white">
          {locale === "nb" ? "Laster..." : "Loading..."}
        </span>
      </div>
    );
  }

  return <TextFieldsView fields={fields} locale={locale} />;
}

// The display alone — also drawn by TextFieldsPanel from its staged fields
// when its section is closed in edit mode.
export function TextFieldsView({ fields, locale }: { fields: { id: string; label: string; value: string }[]; locale: string }) {
  if (fields.length === 0) {
    return <p className="text-sm text-textColorThird">{locale === "nb" ? "Ingen tekstfelt" : "No text fields"}</p>;
  }

  return (
    // Same title/text styling as the editor's rows (TextFieldsPanel), as a
    // plain divided list — no box, matching the other read-only sections.
    <div className="divide-y divide-lineSecondary">
      {fields.map((field) => (
        <div key={field.id} className="py-3 first:pt-0 last:pb-0">
          {isEmptyHtml(field.label) ? null : (
            <div
              className="rich-text-content prose max-w-none font-semibold text-textcolor [&_p]:m-0"
              dangerouslySetInnerHTML={{ __html: sanitizeBlogHtml(field.label) }}
            />
          )}
          {isEmptyHtml(field.value) ? null : (
            <div
              className="rich-text-content prose mt-0.5 max-w-none text-sm text-textColorSecond [&_p]:m-0"
              dangerouslySetInnerHTML={{ __html: sanitizeBlogHtml(field.value) }}
            />
          )}
        </div>
      ))}
    </div>
  );
}
