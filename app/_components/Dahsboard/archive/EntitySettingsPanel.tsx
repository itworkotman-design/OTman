"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { getUserLogoDisplayPath } from "@/lib/users/profileAppearance";
import { Avatar, Chip, LockIcon, SearchPicker } from "./FolderSharingPanel";
import { TagsPanel } from "./TagsPanel";
import type { ArchiveBusinessStatus } from "./types";

type EntitySettingsPanelProps = {
  kind: "item" | "folder";
  id: string;
  name: string;
  description: string | null;
  status: ArchiveBusinessStatus;
  ownerUserId: string;
  locale: string;
  onSaved: () => void;
};

type Person = { userId: string; label: string; sublabel?: string; imageUrl: string | null };

function tr(locale: string, en: string, nb: string) {
  return locale === "nb" ? nb : en;
}

// Only "active" shows up in the archive lists (the root page and folder
// views filter on it); the other three are hidden from browsing.
export const STATUS_META: Record<ArchiveBusinessStatus, { dot: string; en: [string, string]; nb: [string, string] }> = {
  active: { dot: "bg-green-500", en: ["Active", "Shown in the archive"], nb: ["Aktiv", "Vises i arkivet"] },
  draft: { dot: "bg-amber-400", en: ["Draft", "Hidden while it's being set up"], nb: ["Utkast", "Skjult mens den settes opp"] },
  inactive: { dot: "bg-gray-400", en: ["Inactive", "Hidden, not in use right now"], nb: ["Inaktiv", "Skjult, ikke i bruk nå"] },
  archived: { dot: "bg-gray-600", en: ["Archived", "Hidden, kept for reference"], nb: ["Arkivert", "Skjult, beholdt for referanse"] },
};
export const STATUS_OPTIONS: ArchiveBusinessStatus[] = ["active", "draft", "inactive", "archived"];

// Plain heading + content (no box around each part); consecutive sections
// are separated by a thin divider instead.
function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="border-t border-lineSecondary pt-6 first-of-type:border-t-0 first-of-type:pt-0">
      <h3 className="text-lg font-bold text-textcolor">{title}</h3>
      {description && <p className="text-sm text-textColorSecond">{description}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

// A folder/item's own settings, laid out like the Permissions tab: Details
// (name; description is read-only — the package has no update for it),
// Status, Owner and Tags. Name/status/owner are saved together from the
// unsaved-changes bar; tags save immediately (TagsPanel).
//
// Owner: only the current owner can hand it on (the server enforces the
// same rule — checkOwnershipTransfer in lib/docArchive/sharingGuard.ts),
// since the owner is who decides over other Admins' access. Candidates are
// self + /api/archive/coworkers; a current owner outside that set (e.g. no
// longer has Archive access) is resolved via /api/archive/coworkers/resolve
// so they still show by name.
//
// Due/expiry dates live in the Reminders tab (ReminderSettingsPanel).
export function EntitySettingsPanel({ kind, id, name, description, status, ownerUserId, locale, onSaved }: EntitySettingsPanelProps) {
  const currentUser = useCurrentUser();
  const [nextName, setNextName] = useState(name);
  const [nextStatus, setNextStatus] = useState<ArchiveBusinessStatus>(status);
  const [nextOwnerUserId, setNextOwnerUserId] = useState(ownerUserId);
  const [people, setPeople] = useState<Person[]>([]);
  const [changingOwner, setChangingOwner] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isItem = kind === "item";
  const basePath = isItem ? `/api/archive/items/${id}` : `/api/archive/folders/${id}`;
  const isOwner = currentUser?.id === ownerUserId;

  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;

    async function loadPeople() {
      const list: Person[] = [
        {
          userId: currentUser!.id,
          label: currentUser!.username || currentUser!.email,
          sublabel: currentUser!.username ? currentUser!.email : undefined,
          imageUrl: getUserLogoDisplayPath(currentUser!.logoPath),
        },
      ];

      const coworkersRes = await fetch("/api/archive/coworkers", { credentials: "include", cache: "no-store" });
      const coworkersData = await coworkersRes.json().catch(() => null);
      if (coworkersRes.ok && coworkersData?.ok) {
        for (const c of coworkersData.coworkers ?? []) {
          list.push({ userId: c.userId, label: c.username || c.email, sublabel: c.username ? c.email : undefined, imageUrl: c.avatarUrl ?? null });
        }
      }

      if (!list.some((p) => p.userId === ownerUserId)) {
        const resolveRes = await fetch("/api/archive/coworkers/resolve", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userIds: [ownerUserId] }),
        });
        const resolveData = await resolveRes.json().catch(() => null);
        const resolved = resolveData?.ok ? resolveData.users?.[0] : null;
        list.push({ userId: ownerUserId, label: resolved ? resolved.username || resolved.email : ownerUserId, imageUrl: null });
      }

      if (!cancelled) setPeople(list);
    }

    void loadPeople();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, ownerUserId]);

  const trimmedName = nextName.trim();
  const nameDirty = trimmedName.length > 0 && trimmedName !== name;
  const ownerDirty = nextOwnerUserId !== ownerUserId;
  const dirty = nextStatus !== status || nameDirty || ownerDirty;

  function personLabel(userId: string) {
    const person = people.find((p) => p.userId === userId);
    if (!person) return "…";
    return userId === currentUser?.id ? `${person.label} (${tr(locale, "you", "deg")})` : person.label;
  }

  function discard() {
    setNextName(name);
    setNextStatus(status);
    setNextOwnerUserId(ownerUserId);
    setChangingOwner(false);
    setError("");
  }

  async function patch(path: string, body: object, failMessage: string): Promise<boolean> {
    const res = await fetch(`${basePath}/${path}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      setError(data?.reason === "OWNER_ONLY" ? tr(locale, "Only the owner can change the owner.", "Bare eieren kan endre eier.") : data?.reason || failMessage);
      return false;
    }
    return true;
  }

  async function handleSave() {
    if (ownerDirty) {
      const newOwner = personLabel(nextOwnerUserId);
      const question = isItem
        ? tr(locale, `Make ${newOwner} the owner of this item? You'll no longer be able to change admins' access here.`, `Gjøre ${newOwner} til eier av dette elementet? Du vil ikke lenger kunne endre administratorers tilgang her.`)
        : tr(locale, `Make ${newOwner} the owner of this folder? You'll no longer be able to change admins' access here.`, `Gjøre ${newOwner} til eier av denne mappen? Du vil ikke lenger kunne endre administratorers tilgang her.`);
      if (!confirm(question)) return;
    }

    try {
      setSaving(true);
      setError("");
      if (nameDirty && !(await patch("name", { name: trimmedName }, "Failed to update name"))) return;
      if (nextStatus !== status && !(await patch("status", { status: nextStatus }, "Failed to update status"))) return;
      if (ownerDirty && !(await patch("owner", { ownerUserId: nextOwnerUserId }, "Failed to update owner"))) return;
      setChangingOwner(false);
      onSaved();
    } catch {
      setError(tr(locale, "Failed to save changes", "Kunne ikke lagre endringene"));
    } finally {
      setSaving(false);
    }
  }

  const owner = people.find((p) => p.userId === nextOwnerUserId);
  const ownerCandidates = people.filter((p) => p.userId !== nextOwnerUserId);

  return (
    <div className="grid gap-8 pb-4">
      <div>
        <h2 className="text-2xl font-bold text-textcolor sm:text-3xl">{isItem ? tr(locale, "Item settings", "Elementinnstillinger") : tr(locale, "Folder settings", "Mappeinnstillinger")}</h2>
        <p className="mt-1 text-textColorSecond">
          {isItem
            ? tr(locale, "Name, status, owner and tags for this item.", "Navn, status, eier og stikkord for dette elementet.")
            : tr(locale, "Name, status, owner and tags for this folder.", "Navn, status, eier og stikkord for denne mappen.")}
        </p>
      </div>

      <Section title={tr(locale, "Details", "Detaljer")}>
        <div className="grid gap-4">
          <div>
            <label className="block pb-1.5 text-sm font-medium text-textColorSecond">{tr(locale, "Name", "Navn")}</label>
            <input className="customInput h-11 w-full max-w-xl" type="text" value={nextName} onChange={(e) => setNextName(e.target.value)} disabled={saving} />
          </div>
          <div>
            <label className="block pb-1.5 text-sm font-medium text-textColorSecond">{tr(locale, "Description", "Beskrivelse")}</label>
            <div className="min-h-11 max-w-xl whitespace-pre-wrap rounded-lg border border-lineSecondary bg-black/2 px-3 py-2.5 text-textColorSecond">
              {description || <span className="text-textColorThird">{tr(locale, "No description", "Ingen beskrivelse")}</span>}
            </div>
            <p className="pt-1 text-xs text-textColorThird">{tr(locale, "Description can't be edited yet.", "Beskrivelse kan ikke redigeres ennå.")}</p>
          </div>
        </div>
      </Section>

      <Section
        title={tr(locale, "Status", "Status")}
        description={tr(locale, "Only active ones show up when browsing the archive.", "Bare aktive vises når man blar i arkivet.")}
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup">
          {STATUS_OPTIONS.map((option) => {
            const meta = STATUS_META[option];
            const [label, hint] = locale === "nb" ? meta.nb : meta.en;
            const selected = nextStatus === option;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={saving}
                onClick={() => setNextStatus(option)}
                className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  selected ? "border-logoblue bg-logoblue/5" : "border-lineSecondary hover:bg-black/2"
                }`}
              >
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot}`} />
                <span className="min-w-0">
                  <span className={`block font-medium ${selected ? "text-logoblue" : "text-textcolor"}`}>{label}</span>
                  <span className="block text-xs text-textColorThird">{hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section
        title={tr(locale, "Owner", "Eier")}
        description={tr(locale, "The owner always has full access and is the only one who can change admins' access.", "Eieren har alltid full tilgang og er den eneste som kan endre administratorers tilgang.")}
      >
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Avatar label={owner?.label ?? "?"} imageUrl={owner?.imageUrl ?? null} />
            <div className="min-w-0">
              <p className="truncate font-medium text-textcolor">{personLabel(nextOwnerUserId)}</p>
              {owner?.sublabel && <p className="truncate text-xs text-textColorThird">{owner.sublabel}</p>}
            </div>
            {ownerDirty ? <Chip tone="amber">{tr(locale, "New owner — not saved yet", "Ny eier — ikke lagret")}</Chip> : <Chip tone="blue">{tr(locale, "Owner", "Eier")}</Chip>}
            <div className="ml-auto">
              {isOwner ? (
                <button type="button" className="customButtonDefault h-9 px-4 text-sm" onClick={() => setChangingOwner((v) => !v)} disabled={saving}>
                  {changingOwner ? tr(locale, "Cancel", "Avbryt") : tr(locale, "Change owner", "Bytt eier")}
                </button>
              ) : (
                <span className="flex items-center gap-1.5 text-xs text-textColorThird">
                  <LockIcon className="h-4 w-4" />
                  {tr(locale, "Only the owner can change this", "Bare eieren kan endre dette")}
                </span>
              )}
            </div>
          </div>

          {isOwner && changingOwner && (
            <SearchPicker
              options={ownerCandidates.map((p) => ({ id: p.userId, label: p.label, sublabel: p.sublabel, imageUrl: p.imageUrl }))}
              selectedId=""
              onSelect={(userId) => {
                if (!userId) return;
                setNextOwnerUserId(userId);
                setChangingOwner(false);
              }}
              placeholder={tr(locale, "Search for the new owner", "Søk etter ny eier")}
              emptyMessage={tr(locale, "No one found", "Ingen funnet")}
              disabled={saving}
            />
          )}
        </div>
      </Section>

      <Section title={tr(locale, "Tags", "Stikkord")}>
        <TagsPanel kind={kind} id={id} locale={locale} />
      </Section>

      {error && !dirty && <p className="text-sm font-medium text-red-600">{error}</p>}

      {dirty && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-lineSecondary bg-white px-4 py-3 shadow-lg">
          <div className="min-w-0">
            <p className="font-medium text-textcolor">{tr(locale, "You have unsaved changes", "Du har ulagrede endringer")}</p>
            {error && <p className="text-sm font-medium text-red-600">{error}</p>}
          </div>
          <div className="ml-auto flex gap-2">
            <button type="button" className="customButtonDefault h-10 px-4" onClick={discard} disabled={saving}>
              {tr(locale, "Discard", "Forkast")}
            </button>
            <button type="button" className="customButtonEnabled h-10 px-6" onClick={() => void handleSave()} disabled={saving}>
              {saving ? tr(locale, "Saving...", "Lagrer...") : tr(locale, "Save", "Lagre")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
