"use client";

import { useEffect, useId, useRef, useState } from "react";

type TagPickerProps = {
  // Every tag that exists in this archive (suggestions).
  vocabulary: string[];
  // Tags already on the folder/item (or already picked) — not offered again.
  exclude: string[];
  onAdd: (name: string) => void;
  locale: string;
  disabled?: boolean;
};

function tr(locale: string, en: string, nb: string) {
  return locale === "nb" ? nb : en;
}

// Searchable, scrollable tag input: type to filter the archive's existing
// tags, pick one, or create a new one ("Create “x”") when nothing matches
// exactly. Replaces a native <datalist>, which can't scroll, be styled or
// filter properly. Keyboard: ↑/↓ to move, Enter to pick, Esc to close.
// Used by AddEntityModal and TagsPanel.
export function TagPicker({ vocabulary, exclude, onAdd, locale, disabled }: TagPickerProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const trimmed = query.trim();
  const needle = trimmed.toLowerCase();
  const excluded = new Set(exclude.map((t) => t.toLowerCase()));
  const matches = vocabulary
    .filter((t) => !excluded.has(t.toLowerCase()) && (!needle || t.toLowerCase().includes(needle)))
    .sort((a, b) => {
      // Tags starting with the query first, then alphabetical.
      const aStarts = a.toLowerCase().startsWith(needle) ? 0 : 1;
      const bStarts = b.toLowerCase().startsWith(needle) ? 0 : 1;
      return aStarts - bStarts || a.localeCompare(b);
    });
  const exactExists = vocabulary.some((t) => t.toLowerCase() === needle) || excluded.has(needle);
  const canCreate = trimmed.length > 0 && !exactExists;
  // Options in display order: "Create" first (when offered), then matches.
  const options: { value: string; create: boolean }[] = [
    ...(canCreate ? [{ value: trimmed, create: true }] : []),
    ...matches.map((value) => ({ value, create: false })),
  ];

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${highlight}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [highlight, open]);

  function pick(value: string) {
    // Reuse an existing tag's spelling when the typed text matches it.
    const existing = vocabulary.find((t) => t.toLowerCase() === value.trim().toLowerCase());
    const name = (existing ?? value).trim();
    if (!name || excluded.has(name.toLowerCase())) return;
    onAdd(name);
    setQuery("");
    setHighlight(0);
  }

  return (
    <div ref={ref} className="relative w-full">
      <input
        type="search"
        name="archive-tag-search"
        autoComplete="off"
        spellCheck={false}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        className="customInput h-11 w-full [&::-webkit-search-cancel-button]:hidden"
        placeholder={tr(locale, "Search or create a tag", "Søk etter eller opprett stikkord")}
        value={query}
        disabled={disabled}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setHighlight(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setHighlight((h) => Math.min(h + 1, Math.max(options.length - 1, 0)));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlight((h) => Math.max(h - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            const option = open ? options[highlight] : undefined;
            if (option) pick(option.value);
            else if (trimmed) pick(trimmed);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && (
        <div
          id={listId}
          ref={listRef}
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-20 max-h-56 overflow-y-auto rounded-xl border border-lineSecondary bg-white py-1 shadow-lg"
        >
          {options.length === 0 ? (
            <p className="px-4 py-2 text-sm text-textColorThird">
              {vocabulary.length === 0 ? tr(locale, "No tags yet — type to create one", "Ingen stikkord ennå — skriv for å opprette") : tr(locale, "No more tags", "Ingen flere stikkord")}
            </p>
          ) : (
            options.map((option, index) => (
              <button
                key={`${option.create ? "create" : "tag"}:${option.value}`}
                type="button"
                role="option"
                aria-selected={index === highlight}
                data-index={index}
                onMouseEnter={() => setHighlight(index)}
                onClick={() => pick(option.value)}
                className={`flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors ${index === highlight ? "bg-linePrimary" : ""}`}
              >
                {option.create ? (
                  <span className="text-logoblue">
                    + {tr(locale, "Create", "Opprett")} “<span className="font-medium">{option.value}</span>”
                  </span>
                ) : (
                  <span className="rounded-full bg-logoblue/10 px-2.5 py-0.5 font-medium text-logoblue">{option.value}</span>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
