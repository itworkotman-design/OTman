"use client";

import { useEffect, useState } from "react";
import { sanitizeBlogHtml } from "@/lib/blog/sanitizeRichText";
import { isTextSectionEmpty, showBlankLines } from "@/lib/docArchive/textSectionHtml";

type Props = {
  sectionId: string;
  locale: string;
};

// Read-only counterpart to TextPanel for the item view page (ItemView) —
// renders the saved, sanitized HTML with the same line spacing as the editor.
export function TextReadOnly({ sectionId, locale }: Props) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      const res = await fetch(`/api/archive/content-sections/${sectionId}/text`, {
        credentials: "include",
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!cancelled && res.ok && body?.ok) setText(body.text);
      if (!cancelled) setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [sectionId]);

  if (loading) {
    return (
      <div className="flex h-24 w-full animate-pulse items-center justify-center rounded-[20px] bg-gray-300">
        <span className="text-sm font-medium text-white">{locale === "nb" ? "Laster..." : "Loading..."}</span>
      </div>
    );
  }

  return <TextView text={text} />;
}

// The display alone — also drawn by TextPanel from its staged text when its
// section is closed in edit mode (see sectionEditMode.ts). Blank lines,
// line breaks and repeated spaces show exactly as typed: showBlankLines
// keeps empty lines' height, `.archive-text-body` (globals.css) drops the
// paragraph gaps and keeps spaces.
export function TextView({ text }: { text: string }) {
  if (isTextSectionEmpty(text)) return null;

  return (
    <div
      className="archive-text-body rich-text-content prose max-w-none text-sm text-textcolor"
      dangerouslySetInnerHTML={{ __html: showBlankLines(sanitizeBlogHtml(text)) }}
    />
  );
}
