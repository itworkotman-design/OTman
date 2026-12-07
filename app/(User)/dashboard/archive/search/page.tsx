"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { useUserLanguage } from "@/lib/users/language";
import { getModuleAccess } from "@/lib/users/access";
import { searchLimitsFor } from "@/lib/docArchive/searchLimits";
import { codeToUrlPath } from "@/app/_components/Dahsboard/archive/types";
import { EntityIcon } from "@/app/_components/Dahsboard/archive/EntityIcon";
import { ContentSectionTypeIcon } from "@/app/_components/Dahsboard/archive/ContentSectionTypeIcon";
import {
  archiveSearchHref,
  groupSearchResults,
  highlightParts,
  matchSectionType,
  matchSnippet,
  type ArchiveContentMatch,
  type ArchiveSearchResult,
  type GroupedArchiveSearch,
} from "@/app/_components/Dahsboard/archive/searchResults";

// Search results page: what pressing Enter in an archive search box opens
// (?q=<query>[&scope=<folderId>]). Same search as the box's live dropdown
// (GET /api/archive/search-tree), with the larger "page" caps, laid out as
// one scrollable list — folders, then items, each item with the places
// inside it (text, files, spreadsheet cells…) where the query was found.

const PAGE_LIMITS = searchLimitsFor("page");

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "done"; grouped: GroupedArchiveSearch; truncated: boolean };

// A finished request, tagged with the query/scope it was for — anything
// else on screen is derived from comparing that tag with the current URL.
type SearchOutcome =
  | { key: string; ok: false }
  | { key: string; ok: true; grouped: GroupedArchiveSearch; truncated: boolean };

export default function ArchiveSearchPage() {
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <ArchiveSearchResults />
    </Suspense>
  );
}

function ArchiveSearchResults() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = (searchParams.get("q") ?? "").trim();
  const scopeFolderId = searchParams.get("scope")?.trim() || null;

  const currentUser = useCurrentUser();
  const { locale } = useUserLanguage(currentUser);
  const hasAccess = !currentUser || getModuleAccess(currentUser, "ARCHIVE").enabled;
  const t = (nb: string, en: string) => (locale === "nb" ? nb : en);

  const requestKey = query ? `${scopeFolderId ?? ""}|${query}` : null;
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null);
  const [scopeInfo, setScopeInfo] = useState<{ folderId: string; name: string } | null>(null);

  const state: SearchState = !requestKey
    ? { status: "idle" }
    : outcome?.key !== requestKey
      ? { status: "loading" }
      : outcome.ok
        ? { status: "done", grouped: outcome.grouped, truncated: outcome.truncated }
        : { status: "error" };
  const scopeName = scopeInfo && scopeInfo.folderId === scopeFolderId ? scopeInfo.name : null;

  useEffect(() => {
    if (!requestKey) return;

    let cancelled = false;

    const params = new URLSearchParams({ q: query, mode: "page" });
    if (scopeFolderId) params.set("scope", scopeFolderId);

    (async () => {
      try {
        const res = await fetch(`/api/archive/search-tree?${params.toString()}`, {
          credentials: "include",
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !data?.ok) {
          setOutcome({ key: requestKey, ok: false });
          return;
        }
        const results: ArchiveSearchResult[] = data.results ?? [];
        const matches: ArchiveContentMatch[] = data.matches ?? [];
        setOutcome({
          key: requestKey,
          ok: true,
          grouped: groupSearchResults(results, matches),
          truncated: results.length >= PAGE_LIMITS.treeResults || matches.length >= PAGE_LIMITS.contentMatches,
        });
      } catch {
        if (!cancelled) setOutcome({ key: requestKey, ok: false });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [requestKey, query, scopeFolderId]);

  // Name of the folder a scoped search ran in, for the "Searching in …" line.
  useEffect(() => {
    if (!scopeFolderId) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/archive/folders/${encodeURIComponent(scopeFolderId)}/path`, {
          credentials: "include",
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        const last = Array.isArray(data?.path) ? data.path.at(-1) : null;
        if (!cancelled && last && !last.hidden && typeof last.name === "string") {
          setScopeInfo({ folderId: scopeFolderId, name: last.name });
        }
      } catch {
        // The line just says "this folder" without a name.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [scopeFolderId]);

  if (currentUser && !hasAccess) {
    return (
      <div className="w-full">
        <p className="text-textColorThird">{t("Du har ikke tilgang til arkivet.", "You do not have access to the archive.")}</p>
      </div>
    );
  }

  function submit(nextQuery: string) {
    const href = archiveSearchHref(nextQuery, scopeFolderId);
    if (href) router.push(href);
  }

  const wholeArchiveHref = query ? archiveSearchHref(query, null) : null;

  return (
    <div className="w-full">
      <section className="mb-6 flex flex-col gap-3">
        <h1 className="text-2xl font-bold text-logoblue sm:text-[2rem]">{t("Søkeresultater", "Search results")}</h1>

        <SearchInput key={query} initialQuery={query} onSubmit={submit} placeholder={t("Søk i arkivet", "Search archive")} />

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-textColorThird">
          {state.status === "done" && (
            <span>
              {state.grouped.total === 1
                ? t("1 treff", "1 result")
                : t(`${state.grouped.total} treff`, `${state.grouped.total} results`)}
            </span>
          )}
          {scopeFolderId && (
            <>
              <span>
                {t("Søker i", "Searching in")}{" "}
                <span className="font-medium text-textcolor">{scopeName ?? t("denne mappen", "this folder")}</span>
              </span>
              {wholeArchiveHref && (
                <Link href={wholeArchiveHref} className="text-logoblue hover:underline">
                  {t("Søk i hele arkivet", "Search the whole archive")}
                </Link>
              )}
            </>
          )}
        </div>
      </section>

      {state.status === "idle" && (
        <p className="py-10 text-center text-sm text-textColorThird">
          {t("Skriv inn et søk og trykk Enter.", "Type a search and press Enter.")}
        </p>
      )}

      {state.status === "loading" && (
        <p className="py-10 text-center text-sm text-textColorThird">{t("Søker...", "Searching...")}</p>
      )}

      {state.status === "error" && (
        <div className="customContainer flex items-center justify-center border-red-200! bg-red-50 py-10 text-sm font-medium text-red-600">
          {t("Søket feilet. Prøv igjen.", "Search failed. Please try again.")}
        </div>
      )}

      {state.status === "done" && state.grouped.total === 0 && (
        <p className="py-10 text-center text-sm text-textColorThird">
          {t(`Ingen treff for “${query}”.`, `No matches for “${query}”.`)}
        </p>
      )}

      {state.status === "done" && state.grouped.total > 0 && (
        <div className="flex flex-col gap-8">
          {state.grouped.folders.length > 0 && (
            <section>
              <SectionHeading label={t("Mapper", "Folders")} count={state.grouped.folders.length} />
              <ul className="divide-y divide-lineSecondary border-y border-lineSecondary">
                {state.grouped.folders.map((folder) => (
                  <li key={folder.id}>
                    <Link
                      href={`/dashboard/archive/${codeToUrlPath(folder.code)}`}
                      className="flex items-center gap-3 px-2 py-3 hover:bg-linePrimary"
                    >
                      <EntityIcon kind="folder" />
                      <EntityText code={folder.code} name={folder.name} description={folder.description} query={query} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {state.grouped.items.length > 0 && (
            <section>
              <SectionHeading label={t("Elementer", "Items")} count={state.grouped.items.length} />
              <ul className="divide-y divide-lineSecondary border-y border-lineSecondary">
                {state.grouped.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/dashboard/archive/${codeToUrlPath(item.code)}`}
                      className="flex items-start gap-3 px-2 py-3 hover:bg-linePrimary"
                    >
                      <EntityIcon kind="item" />
                      <div className="min-w-0 flex-1">
                        <EntityText code={item.code} name={item.name} description={item.description} query={query} />
                        {item.contentMatches.length > 0 && (
                          <ul className="mt-2 flex flex-col gap-1.5">
                            {item.contentMatches.map((match, index) => (
                              <li key={`${match.kind}-${index}`} className="flex items-start gap-2 text-sm text-textcolor">
                                <ContentSectionTypeIcon
                                  type={matchSectionType(match)}
                                  className="mt-0.5 h-4 w-4 shrink-0 text-textColorThird"
                                />
                                <span className="line-clamp-2 min-w-0 break-words">
                                  <Highlighted text={matchSnippet(match, locale)} query={query} />
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {state.truncated && (
            <p className="pb-6 text-center text-sm text-textColorThird">
              {t(
                "Viser de første treffene. Skriv et mer presist søk for å finne resten.",
                "Showing the first matches. Try a more specific search to find the rest.",
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function SearchInput({
  initialQuery,
  onSubmit,
  placeholder,
}: {
  initialQuery: string;
  onSubmit: (query: string) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState(initialQuery);

  return (
    <form
      role="search"
      className="relative w-full max-w-xl"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(draft);
      }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 fill-none stroke-current text-textColorThird"
      >
        <circle cx="11" cy="11" r="7" strokeWidth="2" />
        <path d="M21 21l-4.3-4.3" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <input
        type="text"
        enterKeyHint="search"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={placeholder}
        // 16px on mobile avoids iOS focus zoom (see ArchiveSearchBar).
        className="w-full rounded-full border border-black/10 py-2.5 pl-[38px] pr-4 text-base shadow-[0_0_6px_rgba(0,0,0,.06)] sm:text-[13px]"
      />
    </form>
  );
}

function SectionHeading({ label, count }: { label: string; count: number }) {
  return (
    <h2 className="mb-2 flex items-baseline gap-2 font-semibold text-logoblue">
      {label}
      <span className="text-sm font-normal text-textColorThird">{count}</span>
    </h2>
  );
}

function EntityText({
  code,
  name,
  description,
  query,
}: {
  code: string;
  name: string;
  description: string | null;
  query: string;
}) {
  return (
    <span className="block min-w-0 flex-1">
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="truncate font-medium text-textcolor">
          <Highlighted text={name} query={query} />
        </span>
        <span className="shrink-0 text-xs text-textColorThird">
          <Highlighted text={code} query={query} />
        </span>
      </span>
      {description && (
        <span className="line-clamp-2 block text-sm text-textColorThird">
          <Highlighted text={description} query={query} />
        </span>
      )}
    </span>
  );
}

function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((part, index) =>
        part.match ? (
          <mark key={index} className="rounded-sm bg-yellow-100 px-0.5 text-inherit">
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}
