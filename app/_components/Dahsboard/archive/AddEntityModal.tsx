"use client";

import { useState } from "react";
import type { ArchiveCoworker } from "@/app/_components/Dahsboard/archive/FolderSharingPanel";
import type { ArchiveSectionSummary } from "@/app/_components/Dahsboard/archive/types";

type CreateResult = { ok: boolean; reason?: string; id?: string };
type CreateSectionResult = { ok: boolean; sectionId?: string; reason?: string };

type EntityKind = "folder" | "item";

// Sentinel <select> value for "create a new section instead of picking an
// existing one" — never a real section id (those are cuids), so it's safe
// to compare against directly.
const NEW_SECTION_VALUE = "__new__";

type AddEntityModalProps = {
  locale: string;
  sections: ArchiveSectionSummary[];
  onClose: () => void;
  onCreateFolder: (name: string, description: string | null, sectionId: string | null) => Promise<CreateResult>;
  // Omitted at the archive root, which has no items of its own (only
  // folders) — the picker step is skipped entirely in that case since
  // there's nothing to pick between.
  onCreateItem?: (name: string, description: string | null, sectionId: string | null) => Promise<CreateResult>;
  onCreateSection: (name: string) => Promise<CreateSectionResult>;
  // Fetches the list of coworkers a grant can target — lazy (only called
  // once the "give access" section is opened) so pages that never touch it
  // don't pay for the request.
  onLoadCoworkers: () => Promise<ArchiveCoworker[]>;
  // Best-effort: fired once per selected coworker after the new folder/item
  // is created. A grant failing doesn't undo the create (it already
  // happened) or block the modal from closing — same "additive access,
  // never blocking" spirit as FolderSharingPanel's own grant flow.
  onGrantAccess: (kind: EntityKind, entityId: string, userId: string) => Promise<{ ok: boolean }>;
  onCreated: () => void;
};

// Admin-only quick-add entry point on the plain browsing views (FolderView
// and the archive root page) — a lighter-weight alternative to visiting the
// full settings page for the common case of "add a folder/item here". Also
// offers filing the new entry into a section (or spinning up a new one) and
// granting specific coworkers access right here, since both decisions are
// usually made at creation time anyway. Company admins keep their default
// access either way (unchanged) — this only ever adds extra people on top,
// never restricts it. Deliberately skips the full FolderSharingPanel's
// group/role sharing and per-grant "manage sharing" toggle: that's rare
// enough at creation time to leave for the settings page afterward.
export function AddEntityModal({
  locale,
  sections,
  onClose,
  onCreateFolder,
  onCreateItem,
  onCreateSection,
  onLoadCoworkers,
  onGrantAccess,
  onCreated,
}: AddEntityModalProps) {
  const [kind, setKind] = useState<EntityKind | null>(onCreateItem ? null : "folder");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sectionChoice, setSectionChoice] = useState("");
  const [newSectionName, setNewSectionName] = useState("");
  const [showAccess, setShowAccess] = useState(false);
  const [coworkers, setCoworkers] = useState<ArchiveCoworker[]>([]);
  const [loadingCoworkers, setLoadingCoworkers] = useState(false);
  const [selectedCoworkerIds, setSelectedCoworkerIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const t = {
    title: locale === "nb" ? "Legg til" : "Add new",
    folder: locale === "nb" ? "Mappe" : "Folder",
    item: locale === "nb" ? "Element" : "Item",
    name: locale === "nb" ? "Navn" : "Name",
    description: locale === "nb" ? "Beskrivelse" : "Description",
    section: locale === "nb" ? "Seksjon" : "Section",
    ungrouped: locale === "nb" ? "Ugruppert" : "Ungrouped",
    newSection: locale === "nb" ? "Ny seksjon..." : "New section...",
    newSectionName: locale === "nb" ? "Navn på ny seksjon" : "New section name",
    giveAccess: locale === "nb" ? "+ Gi tilgang til bestemte kolleger" : "+ Give access to specific coworkers",
    giveAccessHint:
      locale === "nb"
        ? "Administratorer har allerede tilgang som standard. Dette legger til flere, det fjerner ingen."
        : "Admins already have access by default. This only adds more people, never removes anyone.",
    selectCoworker: locale === "nb" ? "Velg en kollega..." : "Select a coworker...",
    loadingCoworkers: locale === "nb" ? "Laster kolleger..." : "Loading coworkers...",
    noCoworkers: locale === "nb" ? "Ingen kolleger tilgjengelig" : "No coworkers available",
    create: locale === "nb" ? "Opprett" : "Create",
    creating: locale === "nb" ? "Oppretter..." : "Creating...",
    cancel: locale === "nb" ? "Avbryt" : "Cancel",
    back: locale === "nb" ? "← Tilbake" : "← Back",
  };

  function reset() {
    setKind(null);
    setName("");
    setDescription("");
    setSectionChoice("");
    setNewSectionName("");
    setShowAccess(false);
    setSelectedCoworkerIds([]);
    setError("");
  }

  async function openAccess() {
    setShowAccess(true);
    if (coworkers.length > 0) return;
    try {
      setLoadingCoworkers(true);
      setCoworkers(await onLoadCoworkers());
    } finally {
      setLoadingCoworkers(false);
    }
  }

  function addCoworker(userId: string) {
    if (!userId || selectedCoworkerIds.includes(userId)) return;
    setSelectedCoworkerIds((prev) => [...prev, userId]);
  }

  function removeCoworker(userId: string) {
    setSelectedCoworkerIds((prev) => prev.filter((id) => id !== userId));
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
          setError(sectionResult.reason || (locale === "nb" ? "Kunne ikke opprette seksjon" : "Failed to create section"));
          return;
        }
        sectionId = sectionResult.sectionId;
      }

      const result =
        kind === "folder"
          ? await onCreateFolder(trimmedName, description.trim() || null, sectionId)
          : await onCreateItem!(trimmedName, description.trim() || null, sectionId);

      if (!result.ok) {
        setError(result.reason || (locale === "nb" ? "Noe gikk galt" : "Something went wrong"));
        return;
      }

      if (result.id && selectedCoworkerIds.length > 0) {
        await Promise.all(selectedCoworkerIds.map((userId) => onGrantAccess(kind, result.id!, userId)));
      }

      onCreated();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  const availableCoworkers = coworkers.filter((c) => !selectedCoworkerIds.includes(c.userId));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-textcolor">{t.title}</h2>
          <button type="button" onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-logoblue text-white cursor-pointer">
            ×
          </button>
        </div>

        {!kind ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              className="rounded-xl border border-lineSecondary px-4 py-3 text-left font-semibold text-textcolor transition-colors hover:border-logoblue hover:bg-linePrimary/40"
              onClick={() => setKind("folder")}
            >
              {t.folder}
            </button>
            {onCreateItem && (
              <button
                type="button"
                className="rounded-xl border border-lineSecondary px-4 py-3 text-left font-semibold text-textcolor transition-colors hover:border-logoblue hover:bg-linePrimary/40"
                onClick={() => setKind("item")}
              >
                {t.item}
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {onCreateItem && (
              <button type="button" className="self-start text-sm text-logoblue hover:underline" onClick={reset}>
                {t.back}
              </button>
            )}

            <div>
              <label className="block pb-1 text-sm">{t.name}</label>
              <input
                className="customInput w-full"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
                autoFocus
              />
            </div>
            <div>
              <label className="block pb-1 text-sm">{t.description}</label>
              <input
                className="customInput w-full"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={submitting}
              />
            </div>
            <div>
              <label className="block pb-1 text-sm">{t.section}</label>
              <select
                className="customInput w-full"
                value={sectionChoice}
                onChange={(e) => setSectionChoice(e.target.value)}
                disabled={submitting}
              >
                <option value="">{t.ungrouped}</option>
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.name}
                  </option>
                ))}
                <option value={NEW_SECTION_VALUE}>{t.newSection}</option>
              </select>
              {sectionChoice === NEW_SECTION_VALUE && (
                <input
                  className="customInput mt-2 w-full"
                  placeholder={t.newSectionName}
                  value={newSectionName}
                  onChange={(e) => setNewSectionName(e.target.value)}
                  disabled={submitting}
                  autoFocus
                />
              )}
            </div>

            {!showAccess ? (
              <button type="button" className="self-start text-sm text-logoblue hover:underline" onClick={() => void openAccess()}>
                {t.giveAccess}
              </button>
            ) : (
              <div>
                <label className="block pb-1 text-sm">{t.giveAccess.replace(/^\+\s*/, "")}</label>
                <p className="mb-2 text-xs text-textColorThird">{t.giveAccessHint}</p>
                {loadingCoworkers ? (
                  <p className="text-sm text-textColorThird">{t.loadingCoworkers}</p>
                ) : (
                  <>
                    <select
                      className="customInput w-full"
                      value=""
                      onChange={(e) => addCoworker(e.target.value)}
                      disabled={submitting || availableCoworkers.length === 0}
                    >
                      <option value="">{availableCoworkers.length === 0 ? t.noCoworkers : t.selectCoworker}</option>
                      {availableCoworkers.map((c) => (
                        <option key={c.userId} value={c.userId}>
                          {c.username || c.email}
                        </option>
                      ))}
                    </select>
                    {selectedCoworkerIds.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {selectedCoworkerIds.map((userId) => {
                          const coworker = coworkers.find((c) => c.userId === userId);
                          return (
                            <span
                              key={userId}
                              className="inline-flex items-center gap-1.5 rounded-full border border-lineSecondary bg-black/2 px-3 py-1 text-sm font-medium text-textcolor"
                            >
                              {coworker?.username || coworker?.email || userId}
                              <button
                                type="button"
                                className="text-textColorThird hover:text-red-600"
                                onClick={() => removeCoworker(userId)}
                                disabled={submitting}
                              >
                                ×
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {error && <p className="text-sm font-medium text-red-600">{error}</p>}

            <div className="flex justify-end gap-2">
              <button type="button" className="customButtonDefault h-10 px-4" onClick={onClose} disabled={submitting}>
                {t.cancel}
              </button>
              <button
                type="button"
                className="customButtonEnabled h-10 px-4"
                onClick={() => void handleCreate()}
                disabled={
                  submitting || !name.trim() || (sectionChoice === NEW_SECTION_VALUE && !newSectionName.trim())
                }
              >
                {submitting ? t.creating : t.create}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
