"use client";

import { useEffect, useState } from "react";
import { useCurrentUser } from "@/lib/users/useCurrentUser";
import { getUserLogoDisplayPath } from "@/lib/users/profileAppearance";
import { Avatar, SearchPicker, type ArchiveCoworker, type ArchiveRoleOption } from "./FolderSharingPanel";
import { STATUS_META, STATUS_OPTIONS } from "./EntitySettingsPanel";
import { planNewEntitySetup } from "./newEntitySetup";
import { TagPicker } from "./TagPicker";
import type { ArchiveBusinessStatus, ArchiveSectionSummary, ArchiveTagSummary } from "./types";

type CreateResult = { ok: boolean; reason?: string; id?: string };
type CreateSectionResult = { ok: boolean; sectionId?: string; reason?: string };

type EntityKind = "folder" | "item";

// Sentinel <select> value for "create a new section instead of picking an
// existing one" — never a real section id (those are cuids).
const NEW_SECTION_VALUE = "__new__";

type AddEntityModalProps = {
  locale: string;
  sections: ArchiveSectionSummary[];
  onClose: () => void;
  onCreateFolder: (name: string, description: string | null, sectionId: string | null) => Promise<CreateResult>;
  // Omitted at the archive root, which has no items of its own (items must
  // live in a folder) — the Folder/Item picker step is skipped there.
  onCreateItem?: (name: string, description: string | null, sectionId: string | null) => Promise<CreateResult>;
  onCreateSection: (name: string) => Promise<CreateSectionResult>;
  onCreated: () => void;
  // Skip the Folder/Item picker and open straight on that form (the tree's
  // "New folder" / "New item" menu entries).
  initialKind?: EntityKind;
};

type Person = { userId: string; label: string; sublabel?: string; imageUrl: string | null; isAdmin: boolean };

function tr(locale: string, en: string, nb: string) {
  return locale === "nb" ? nb : en;
}

// Admin-only quick-add on the browsing views (FolderView and the archive
// root page) and the explorer tree's ⋯ menu (TreeAddEntityModal). Name, description and section up front; tags, status, owner
// and access (coworkers + groups) under "Advanced settings". After the
// create call it runs the extra setup itself, against the same generic
// endpoints the settings pages use (planned by newEntitySetup.ts — owner is
// handed over last). Setup is best-effort: a failed step doesn't undo the
// create, it's reported once the dialog closes.
export function AddEntityModal({ locale, sections, onClose, onCreateFolder, onCreateItem, onCreateSection, onCreated, initialKind }: AddEntityModalProps) {
  const currentUser = useCurrentUser();
  const [kind, setKind] = useState<EntityKind | null>(initialKind ?? (onCreateItem ? null : "folder"));
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sectionChoice, setSectionChoice] = useState("");
  const [newSectionName, setNewSectionName] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [status, setStatus] = useState<ArchiveBusinessStatus>("active");
  const [ownerUserId, setOwnerUserId] = useState<string | null>(null);
  const [changingOwner, setChangingOwner] = useState(false);
  const [accessUserIds, setAccessUserIds] = useState<string[]>([]);
  const [accessGroupIds, setAccessGroupIds] = useState<string[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [groups, setGroups] = useState<ArchiveRoleOption[]>([]);
  const [tagVocabulary, setTagVocabulary] = useState<ArchiveTagSummary[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Tag suggestions, people and groups — loaded once the dialog opens.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [tagsRes, coworkersRes, rolesRes] = await Promise.all([
        fetch("/api/archive/tags", { credentials: "include", cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("/api/archive/coworkers", { credentials: "include", cache: "no-store" }).then((r) => r.json()).catch(() => null),
        fetch("/api/archive/roles", { credentials: "include", cache: "no-store" }).then((r) => r.json()).catch(() => null),
      ]);
      if (cancelled) return;
      if (tagsRes?.ok) setTagVocabulary(tagsRes.tags ?? []);
      if (rolesRes?.ok) setGroups(rolesRes.roles ?? []);
      if (coworkersRes?.ok) {
        setPeople(
          ((coworkersRes.coworkers ?? []) as ArchiveCoworker[]).map((c) => ({
            userId: c.userId,
            label: c.username || c.email,
            sublabel: c.username ? c.email : undefined,
            imageUrl: c.avatarUrl ?? null,
            isAdmin: c.archiveLevel === "ADMIN",
          })),
        );
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const me: Person | null = currentUser
    ? {
        userId: currentUser.id,
        label: currentUser.username || currentUser.email,
        sublabel: currentUser.username ? currentUser.email : undefined,
        imageUrl: getUserLogoDisplayPath(currentUser.logoPath),
        isAdmin: true,
      }
    : null;
  const effectiveOwnerId = ownerUserId ?? me?.userId ?? null;
  const everyone = me ? [me, ...people] : people;
  const owner = everyone.find((p) => p.userId === effectiveOwnerId) ?? null;

  // Admins already have access by default, so only Viewers and groups are
  // worth adding. The owner must be an Admin (a Viewer can't manage it).
  const accessCandidates = [
    ...people
      .filter((p) => !p.isAdmin && !accessUserIds.includes(p.userId))
      .map((p) => ({ id: `user:${p.userId}`, label: p.label, sublabel: p.sublabel, imageUrl: p.imageUrl })),
    ...groups
      .filter((g) => !accessGroupIds.includes(g.id))
      .map((g) => ({ id: `role:${g.id}`, label: g.name, sublabel: tr(locale, "Group", "Gruppe"), isGroup: true })),
  ];
  const ownerCandidates = everyone
    .filter((p) => p.isAdmin && p.userId !== effectiveOwnerId)
    .map((p) => ({ id: p.userId, label: p.label, sublabel: p.sublabel, imageUrl: p.imageUrl }));

  function addTag(name: string) {
    if (tags.some((t) => t.toLowerCase() === name.toLowerCase())) return;
    setTags((prev) => [...prev, name]);
  }

  function reset() {
    setKind(null);
    setError("");
  }

  async function runSetup(entityKind: EntityKind, entityId: string): Promise<string[]> {
    const steps = planNewEntitySetup({
      kind: entityKind,
      id: entityId,
      creatorUserId: me?.userId ?? "",
      tags,
      userIds: accessUserIds,
      groupIds: accessGroupIds,
      status,
      ownerUserId: effectiveOwnerId ?? me?.userId ?? "",
    });

    const failures: string[] = [];
    for (const step of steps) {
      try {
        const res = await fetch(step.path, {
          method: step.method,
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(step.body),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) failures.push(step.path.split("/").pop() ?? step.path);
      } catch {
        failures.push(step.path.split("/").pop() ?? step.path);
      }
    }
    return failures;
  }

  async function handleCreate() {
    if (!kind) return;
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const creatingNewSection = sectionChoice === NEW_SECTION_VALUE;
    const trimmedSectionName = newSectionName.trim();
    if (creatingNewSection && !trimmedSectionName) return;

    try {
      setSubmitting(true);
      setError("");

      let sectionId: string | null = creatingNewSection ? null : sectionChoice || null;
      if (creatingNewSection) {
        const sectionResult = await onCreateSection(trimmedSectionName);
        if (!sectionResult.ok || !sectionResult.sectionId) {
          setError(sectionResult.reason || tr(locale, "Failed to create section", "Kunne ikke opprette seksjon"));
          return;
        }
        sectionId = sectionResult.sectionId;
      }

      const result =
        kind === "folder"
          ? await onCreateFolder(trimmedName, description.trim() || null, sectionId)
          : await onCreateItem!(trimmedName, description.trim() || null, sectionId);

      if (!result.ok) {
        setError(result.reason || tr(locale, "Something went wrong", "Noe gikk galt"));
        return;
      }

      const failures = result.id ? await runSetup(kind, result.id) : [];
      onCreated();
      onClose();
      if (failures.length > 0) {
        alert(
          tr(
            locale,
            `Created, but some settings couldn't be applied (${failures.join(", ")}). You can set them on its settings page.`,
            `Opprettet, men noen innstillinger kunne ikke brukes (${failures.join(", ")}). Du kan sette dem på innstillingssiden.`,
          ),
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const label = "block pb-1.5 text-sm font-medium text-textColorSecond";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-textcolor">
            {kind === "folder" ? tr(locale, "New folder", "Ny mappe") : kind === "item" ? tr(locale, "New item", "Nytt element") : tr(locale, "Add new", "Legg til")}
          </h2>
          <button type="button" onClick={onClose} className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full bg-logoblue text-white" aria-label={tr(locale, "Close", "Lukk")}>
            ×
          </button>
        </div>

        {!kind ? (
          <div className="flex flex-col gap-2">
            {(["folder", "item"] as const)
              .filter((k) => k === "folder" || onCreateItem)
              .map((k) => (
                <button
                  key={k}
                  type="button"
                  className="rounded-xl border border-lineSecondary px-4 py-3 text-left font-semibold text-textcolor transition-colors hover:border-logoblue hover:bg-linePrimary/40"
                  onClick={() => setKind(k)}
                >
                  {k === "folder" ? tr(locale, "Folder", "Mappe") : tr(locale, "Item", "Element")}
                </button>
              ))}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {onCreateItem && (
              <button type="button" className="self-start text-sm text-logoblue hover:underline" onClick={reset}>
                {tr(locale, "← Back", "← Tilbake")}
              </button>
            )}

            <div>
              <label className={label}>{tr(locale, "Name", "Navn")}</label>
              <input className="customInput h-11 w-full" value={name} onChange={(e) => setName(e.target.value)} disabled={submitting} autoFocus />
            </div>
            <div>
              <label className={label}>{tr(locale, "Description", "Beskrivelse")}</label>
              <input className="customInput h-11 w-full" value={description} onChange={(e) => setDescription(e.target.value)} disabled={submitting} />
            </div>
            {/* Section (optional): existing sections as tap-to-pick chips;
                a new section is a button first, its name field only once
                tapped. Without sections only that button shows. */}
            <div>
              <span className={label}>{tr(locale, "Section (optional)", "Seksjon (valgfritt)")}</span>
              {sectionChoice === NEW_SECTION_VALUE ? (
                <div className="flex items-center gap-2">
                  <input
                    className="customInput h-11 min-w-0 flex-1"
                    placeholder={tr(locale, "New section name", "Navn på ny seksjon")}
                    value={newSectionName}
                    onChange={(e) => setNewSectionName(e.target.value)}
                    disabled={submitting}
                    autoFocus
                  />
                  <button
                    type="button"
                    className="shrink-0 px-2 text-sm text-textColorThird hover:text-textcolor"
                    onClick={() => {
                      setSectionChoice("");
                      setNewSectionName("");
                    }}
                    disabled={submitting}
                  >
                    {tr(locale, "Cancel", "Avbryt")}
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tr(locale, "Section", "Seksjon")}>
                  {sections.length > 0 &&
                    [{ id: "", name: tr(locale, "No section", "Ingen seksjon") }, ...sections].map((section) => {
                      const selected = sectionChoice === section.id;
                      return (
                        <button
                          key={section.id || "none"}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setSectionChoice(section.id)}
                          disabled={submitting}
                          className={`h-9 rounded-full border px-3.5 text-sm font-medium transition-colors ${
                            selected
                              ? "border-logoblue bg-logoblue text-white"
                              : "border-lineSecondary bg-white text-textColorSecond hover:border-logoblue hover:text-logoblue"
                          }`}
                        >
                          {section.name}
                        </button>
                      );
                    })}
                  <button
                    type="button"
                    onClick={() => setSectionChoice(NEW_SECTION_VALUE)}
                    disabled={submitting}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed border-lineSecondary px-3.5 text-sm font-medium text-textColorSecond transition-colors hover:border-logoblue hover:text-logoblue"
                  >
                    <span className="text-base leading-none">+</span>
                    {tr(locale, "New section", "Ny seksjon")}
                  </button>
                </div>
              )}
            </div>

            <div className="border-t border-lineSecondary pt-3">
              <button
                type="button"
                className="flex w-full items-center gap-2 text-left font-semibold text-textcolor"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className={`shrink-0 transition-transform ${showAdvanced ? "rotate-90" : ""}`} aria-hidden="true">
                  <path d="M5 3l6 5-6 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {tr(locale, "Advanced settings", "Avanserte innstillinger")}
                {!showAdvanced && (tags.length > 0 || status !== "active" || effectiveOwnerId !== me?.userId || accessUserIds.length + accessGroupIds.length > 0) && (
                  <span className="ml-1 h-2 w-2 rounded-full bg-logoblue" title={tr(locale, "Changed", "Endret")} />
                )}
              </button>

              {showAdvanced && (
                <div className="mt-4 flex flex-col gap-5">
                  <div>
                    <label className={label}>{tr(locale, "Tags", "Stikkord")}</label>
                    {tags.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-2">
                        {tags.map((tag) => (
                          <span key={tag} className="flex items-center gap-2 rounded-full bg-logoblue/10 px-3 py-1 text-sm font-medium text-logoblue">
                            {tag}
                            <button
                              type="button"
                              className="text-logoblue/70 hover:text-red-600"
                              onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                              aria-label={tr(locale, `Remove ${tag}`, `Fjern ${tag}`)}
                              disabled={submitting}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <TagPicker
                      vocabulary={tagVocabulary.map((tag) => tag.name)}
                      exclude={tags}
                      onAdd={addTag}
                      locale={locale}
                      disabled={submitting}
                    />
                  </div>
                  <div>
                    <label className={label}>{tr(locale, "Status", "Status")}</label>
                    <div className="flex flex-wrap gap-2" role="radiogroup">
                      {STATUS_OPTIONS.map((option) => {
                        const [optionLabel, hint] = locale === "nb" ? STATUS_META[option].nb : STATUS_META[option].en;
                        const selected = status === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            title={hint}
                            disabled={submitting}
                            onClick={() => setStatus(option)}
                            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                              selected ? "border-logoblue bg-logoblue/5 font-medium text-logoblue" : "border-lineSecondary text-textcolor hover:bg-black/2"
                            }`}
                          >
                            <span className={`h-2 w-2 rounded-full ${STATUS_META[option].dot}`} />
                            {optionLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className={label}>{tr(locale, "Owner", "Eier")}</label>
                    <div className="flex items-center gap-3">
                      <Avatar label={owner?.label ?? "?"} imageUrl={owner?.imageUrl ?? null} />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-textcolor">
                          {owner?.label ?? "…"}
                          {owner && owner.userId === me?.userId ? ` (${tr(locale, "you", "deg")})` : ""}
                        </p>
                        {owner?.sublabel && <p className="truncate text-xs text-textColorThird">{owner.sublabel}</p>}
                      </div>
                      <button type="button" className="customButtonDefault ml-auto h-9 px-4 text-sm" onClick={() => setChangingOwner((v) => !v)} disabled={submitting}>
                        {changingOwner ? tr(locale, "Cancel", "Avbryt") : tr(locale, "Change", "Bytt")}
                      </button>
                    </div>
                    {changingOwner && (
                      <div className="mt-2 flex">
                        <SearchPicker
                          options={ownerCandidates}
                          selectedId=""
                          onSelect={(userId) => {
                            if (!userId) return;
                            setOwnerUserId(userId);
                            setChangingOwner(false);
                          }}
                          placeholder={tr(locale, "Search admins", "Søk etter administratorer")}
                          emptyMessage={tr(locale, "No admins found", "Ingen administratorer funnet")}
                          disabled={submitting}
                        />
                      </div>
                    )}
                    <p className="pt-1 text-xs text-textColorThird">
                      {tr(locale, "Only admins can own. The owner decides over other admins' access.", "Bare administratorer kan eie. Eieren bestemmer over andre administratorers tilgang.")}
                    </p>
                  </div>

                  <div>
                    <label className={label}>{tr(locale, "Access", "Tilgang")}</label>
                    <div className="flex">
                      <SearchPicker
                        options={accessCandidates}
                        selectedId=""
                        onSelect={(id) => {
                          if (id.startsWith("user:")) setAccessUserIds((prev) => [...prev, id.slice(5)]);
                          else if (id.startsWith("role:")) setAccessGroupIds((prev) => [...prev, id.slice(5)]);
                        }}
                        placeholder={tr(locale, "Search coworkers or groups", "Søk etter kolleger eller grupper")}
                        emptyMessage={tr(locale, "No one to add", "Ingen å legge til")}
                        disabled={submitting}
                      />
                    </div>
                    {accessUserIds.length + accessGroupIds.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {accessUserIds.map((userId) => {
                          const person = people.find((p) => p.userId === userId);
                          return (
                            <span key={userId} className="inline-flex items-center gap-2 rounded-full border border-lineSecondary py-1 pl-1 pr-3 text-sm font-medium text-textcolor">
                              <Avatar label={person?.label ?? "?"} imageUrl={person?.imageUrl ?? null} size="sm" />
                              {person?.label ?? userId}
                              <button type="button" className="text-textColorThird hover:text-red-600" onClick={() => setAccessUserIds((prev) => prev.filter((id) => id !== userId))} disabled={submitting} aria-label={tr(locale, "Remove", "Fjern")}>
                                ×
                              </button>
                            </span>
                          );
                        })}
                        {accessGroupIds.map((groupId) => {
                          const group = groups.find((g) => g.id === groupId);
                          return (
                            <span key={groupId} className="inline-flex items-center gap-2 rounded-full border border-lineSecondary py-1 pl-1 pr-3 text-sm font-medium text-textcolor">
                              <Avatar label={group?.name ?? "?"} isGroup size="sm" />
                              {group?.name ?? groupId}
                              <button type="button" className="text-textColorThird hover:text-red-600" onClick={() => setAccessGroupIds((prev) => prev.filter((id) => id !== groupId))} disabled={submitting} aria-label={tr(locale, "Remove", "Fjern")}>
                                ×
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <p className="pt-1 text-xs text-textColorThird">
                      {tr(locale, "Admins already have access. Add viewers or groups — people added to a group later get access automatically.", "Administratorer har allerede tilgang. Legg til seere eller grupper — de som legges til i en gruppe senere får tilgang automatisk.")}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {error && <p className="text-sm font-medium text-red-600">{error}</p>}

            <div className="flex justify-end gap-2">
              <button type="button" className="customButtonDefault h-10 px-4" onClick={onClose} disabled={submitting}>
                {tr(locale, "Cancel", "Avbryt")}
              </button>
              <button
                type="button"
                className="customButtonEnabled h-10 px-5"
                onClick={() => void handleCreate()}
                disabled={submitting || !name.trim() || (sectionChoice === NEW_SECTION_VALUE && !newSectionName.trim())}
              >
                {submitting ? tr(locale, "Creating...", "Oppretter...") : tr(locale, "Create", "Opprett")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
