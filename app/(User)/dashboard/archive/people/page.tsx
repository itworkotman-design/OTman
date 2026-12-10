"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { useUserLanguage } from "@/lib/users/language";
import { getModuleAccess } from "@/lib/users/access";
import { DestinationPicker } from "@/app/_components/Dahsboard/archive/DestinationPicker";
import { SaveToast } from "@/app/_components/Dahsboard/archive/SaveToast";
import type { PeopleItemRef, PeopleOverview, PeoplePersonRef } from "@/lib/docArchive/people/overview";
import type { PeopleFolderKey } from "@/lib/docArchive/people/folders";

// Archive admins link the people in OtmanAccounting to their one Archive item (lib/docArchive/people/link.ts), and
// pick the folders new people's items go to. People whose items were found by name are listed with those items ticked;
// ticking more than one merges them into the first.

type Translate = (nb: string, en: string) => string;

export default function ArchivePeoplePage() {
  const currentUser = useCurrentUser();
  const { locale } = useUserLanguage(currentUser);
  const t: Translate = (nb, en) => (locale === "nb" ? nb : en);
  const archiveAccess = currentUser ? getModuleAccess(currentUser, "ARCHIVE") : { enabled: true, level: "ADMIN" as const };
  const hasAccess = archiveAccess.enabled && archiveAccess.level === "ADMIN";

  const [overview, setOverview] = useState<PeopleOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [toast, setToast] = useState<{ key: number; message: string } | null>(null);
  const [busyPersonId, setBusyPersonId] = useState<string | null>(null);
  const [pickingFolder, setPickingFolder] = useState<PeopleFolderKey | null>(null);

  async function load() {
    try {
      setLoading(true);
      const res = await fetch("/api/archive/people", { credentials: "include", cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError(data?.message || t("Kunne ikke laste personene", "Couldn't load the people"));
        return;
      }
      setOverview(data as PeopleOverview);
    } catch {
      setError(t("Kunne ikke laste personene", "Couldn't load the people"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!currentUser || !hasAccess) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, hasAccess]);

  async function link(person: PeoplePersonRef, itemIds: string[]) {
    const [mainItemId, ...mergeItemIds] = itemIds;
    try {
      setBusyPersonId(person.id);
      setError("");
      setNotes([]);
      const res = await fetch("/api/archive/people/links", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountingPersonId: person.id, mainItemId, mergeItemIds }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setError(data?.message || t("Kunne ikke koble", "Couldn't link"));
        return;
      }
      setNotes(data.notes ?? []);
      setToast({ key: Date.now(), message: t(`${person.name} er koblet`, `${person.name} is linked`) });
      await load();
    } catch {
      setError(t("Kunne ikke koble", "Couldn't link"));
    } finally {
      setBusyPersonId(null);
    }
  }

  async function saveFolder(key: PeopleFolderKey, folderId: string): Promise<{ ok: true } | { ok: false; reason?: string }> {
    const res = await fetch("/api/archive/people/folders", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, folderId }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    return res?.ok && data?.ok ? { ok: true } : { ok: false, reason: data?.reason };
  }

  if (currentUser && !hasAccess) {
    return <p className="text-textColorThird">{t("Du har ikke tilgang til dette.", "You do not have access to this.")}</p>;
  }

  const folderRows: { key: PeopleFolderKey; label: string }[] = [
    { key: "employee", label: t("Nye ansatte", "New employees") },
    { key: "partner", label: t("Nye partnere", "New partners") },
    { key: "inactive", label: t("Sluttet", "Stopped working") },
  ];

  return (
    <div className="w-full">
      <Link href="/dashboard/archive" className="mb-4 inline-block text-sm text-textColorThird hover:underline">
        {t("← Tilbake til arkivet", "← Back to archive")}
      </Link>
      <h1 className="mb-10 whitespace-nowrap text-2xl font-semibold text-logoblue lg:text-4xl">{t("Personer", "People")}</h1>

      {error && <div className="customContainer mb-6 border-red-200! bg-red-50 px-4 py-4 text-sm font-medium text-red-600">{error}</div>}
      {notes.length > 0 && (
        <ul className="customContainer mb-6 flex flex-col gap-1 border-amber-200! bg-amber-50 px-4 py-4 text-sm text-amber-800">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      {loading && !overview ? (
        <p className="py-10 text-center text-sm text-textColorThird">{t("Laster...", "Loading...")}</p>
      ) : (
        overview && (
          <div className="flex flex-col gap-12">
            <section>
              <h2 className="mb-3 font-semibold text-logoblue">{t("Mapper", "Folders")}</h2>
              <div className="customContainer divide-y divide-lineSecondary">
                {folderRows.map(({ key, label }) => {
                  const folder = overview.folders[key];
                  return (
                    <div key={key} className="flex min-h-11 items-center gap-4 px-2 py-2">
                      <span className="w-40 shrink-0 font-medium text-textcolor">{label}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-textColorSecond">{folder?.path ?? "—"}</span>
                      <button type="button" className="customButtonDefault shrink-0" onClick={() => setPickingFolder(key)}>
                        {folder ? t("Endre", "Change") : t("Velg", "Pick")}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {overview.toLink.length > 0 && (
              <section>
                <h2 className="mb-3 font-semibold text-logoblue">{t("Til kobling", "To link")}</h2>
                <div className="customContainer divide-y divide-lineSecondary">
                  {overview.toLink.map(({ person, suggestions }) => (
                    <SuggestionRow
                      key={person.id}
                      person={person}
                      suggestions={suggestions}
                      busy={busyPersonId === person.id}
                      onLink={(ids) => void link(person, ids)}
                      t={t}
                    />
                  ))}
                </div>
              </section>
            )}

            {overview.notInArchive.length > 0 && (
              <section>
                <h2 className="mb-3 font-semibold text-logoblue">{t("Ikke i arkivet", "Not in Archive")}</h2>
                <div className="customContainer divide-y divide-lineSecondary">
                  {overview.notInArchive.map((person) => (
                    <PickRow
                      key={person.id}
                      person={person}
                      items={overview.unlinkedItems}
                      busy={busyPersonId === person.id}
                      onLink={(id) => void link(person, [id])}
                      t={t}
                    />
                  ))}
                </div>
              </section>
            )}

            {overview.linked.length > 0 && (
              <section>
                <h2 className="mb-3 font-semibold text-logoblue">{t("Koblet", "Linked")}</h2>
                <div className="customContainer divide-y divide-lineSecondary">
                  {overview.linked.map(({ linkId, person, item }) => (
                    <div key={linkId} className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 px-2 py-2">
                      <PersonName person={person} t={t} />
                      {item ? (
                        <Link href={item.href} className="min-w-0 flex-1 truncate text-sm text-logoblue hover:underline">
                          {item.name} <span className="text-textColorThird">· {item.folderPath}</span>
                        </Link>
                      ) : (
                        <span className="flex-1 text-sm text-textColorThird">{t("Elementet er borte", "The item is gone")}</span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )
      )}

      {pickingFolder && (
        <DestinationPicker
          kind="item"
          entityId=""
          entityName={folderRows.find((r) => r.key === pickingFolder)!.label}
          locale={locale}
          title={t("Mappe for", "Folder for")}
          confirmHereLabel={t("Velg denne mappen", "Pick this folder")}
          onClose={() => setPickingFolder(null)}
          onSubmit={(folderId) => saveFolder(pickingFolder, folderId)}
          errorText={() => t("Kunne ikke lagre mappen", "Couldn't save the folder")}
          onSuccess={() => {
            setPickingFolder(null);
            setToast({ key: Date.now(), message: t("Lagret", "Saved") });
            void load();
          }}
        />
      )}
      {toast && <SaveToast key={toast.key} message={toast.message} onDismiss={() => setToast(null)} />}
    </div>
  );
}

function PersonName({ person, t }: { person: PeoplePersonRef; t: Translate }) {
  return (
    <span className="w-56 shrink-0 truncate font-medium text-textcolor">
      {person.name}
      {person.type === "PARTNER_COMPANY" && <span className="ml-2 text-sm font-normal text-textColorThird">{t("Partner", "Partner")}</span>}
      {!person.active && <span className="ml-2 text-sm font-normal text-textColorThird">{t("Sluttet", "Stopped")}</span>}
    </span>
  );
}

/** A person with the items that look like theirs: exact matches ticked (or else the first). Ticking more merges. */
function SuggestionRow({
  person,
  suggestions,
  busy,
  onLink,
  t,
}: {
  person: PeoplePersonRef;
  suggestions: (PeopleItemRef & { match: "exact" | "close" })[];
  busy: boolean;
  onLink: (itemIds: string[]) => void;
  t: Translate;
}) {
  const [ticked, setTicked] = useState<Set<string>>(() => {
    const exact = suggestions.filter((s) => s.match === "exact").map((s) => s.id);
    return new Set(exact.length ? exact : [suggestions[0].id]);
  });
  const ids = suggestions.filter((s) => ticked.has(s.id)).map((s) => s.id);
  const toggle = (id: string) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-2 px-2 py-3">
      <span className="pt-0.5">
        <PersonName person={person} t={t} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {suggestions.map((s) => (
          <label key={s.id} className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={ticked.has(s.id)} onChange={() => toggle(s.id)} />
            <span className="min-w-0 truncate text-textcolor">
              {s.name} <span className="text-textColorThird">· {s.folderPath}</span>
            </span>
          </label>
        ))}
      </div>
      {ids.length > 0 && (
        <button type="button" className="customButtonEnabled shrink-0" disabled={busy} onClick={() => onLink(ids)}>
          {busy ? "..." : ids.length > 1 ? t("Slå sammen og koble", "Merge and link") : t("Koble", "Link")}
        </button>
      )}
    </div>
  );
}

/** A person with no item found by name: pick one by hand. */
function PickRow({
  person,
  items,
  busy,
  onLink,
  t,
}: {
  person: PeoplePersonRef;
  items: PeopleItemRef[];
  busy: boolean;
  onLink: (itemId: string) => void;
  t: Translate;
}) {
  const [itemId, setItemId] = useState("");
  const groups = new Map<string, PeopleItemRef[]>();
  for (const item of items) groups.set(item.folderPath, [...(groups.get(item.folderPath) ?? []), item]);

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2 px-2 py-2">
      <PersonName person={person} t={t} />
      <select className="customInput min-w-0 flex-1" value={itemId} onChange={(e) => setItemId(e.target.value)} aria-label={t("Element", "Item")}>
        <option value="">—</option>
        {[...groups].map(([path, group]) => (
          <optgroup key={path} label={path}>
            {group.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {itemId && (
        <button type="button" className="customButtonEnabled shrink-0" disabled={busy} onClick={() => onLink(itemId)}>
          {busy ? "..." : t("Koble", "Link")}
        </button>
      )}
    </div>
  );
}
