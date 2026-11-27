"use client";

// The line under a folder/item page title: its display code (e.g. "1.2F.3")
// as a small chip, then its description. The code no longer shows anywhere
// else on the page since the breadcrumb moved to the explorer's address
// bar, and it's worth seeing: the archive search matches codes, so it's how
// you find the folder/item again. `select-all` makes one click select the
// whole code for copying. Renders nothing when there's neither.
export function EntityCodeLine({ code, description, locale }: { code: string | null; description: string | null; locale: string }) {
  if (!code && !description) return null;
  return (
    <p className="flex max-w-xl flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-textColorThird">
      {code && (
        <span
          className="select-all rounded-md bg-black/5 px-1.5 py-0.5 font-mono text-xs font-semibold text-textColorSecond"
          title={locale === "nb" ? "Kode – søk etter den for å finne dette igjen" : "Code – search for it to find this again"}
        >
          {code}
        </span>
      )}
      {description && <span>{description}</span>}
    </p>
  );
}
