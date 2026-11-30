"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { describeGrant, initialsFor, type GrantBase, type SharingAction } from "./sharingLevels";
import type { InheritedAccessRow } from "./inheritedAccess";

export type ArchivePermissionAction = SharingAction;
export type ArchivePermissionSubjectType = "user" | "role";
export type ArchivePermissionEffect = "allow" | "deny";

export type ArchivePermissionRule = {
  subjectType: ArchivePermissionSubjectType;
  subjectId: string;
  action: ArchivePermissionAction;
  effect: ArchivePermissionEffect;
};

export type ArchiveCoworker = {
  userId: string;
  email: string;
  username: string | null;
  // Their company-wide ARCHIVE module level (User Management), not a
  // per-share choice — sharing directly with a coworker always gives them
  // the access their role already implies (Admin -> can edit, Viewer -> can
  // only view). The server derives it; the panel only previews it.
  archiveLevel: "ADMIN" | "VIEWER";
  // Their profile picture as a displayable URL (see /api/archive/coworkers),
  // null/absent when none is set — the avatar then falls back to initials.
  avatarUrl?: string | null;
};

export type ArchiveRoleOption = {
  id: string;
  name: string;
};

// One row per person who effectively has access via the company's
// Admin/Viewer default (see lib/docArchive/folderAccessList.ts) — not a
// local grant, so there's nothing to revoke; "Remove" instead adds a local
// deny on this folder that overrides it (and cascades to subfolders).
export type FolderDefaultAccessRow = {
  userId: string;
  source: "admin-role" | "viewer-role";
};

type SharedSubject = {
  subjectType: ArchivePermissionSubjectType;
  subjectId: string;
  actions: ArchivePermissionAction[];
  // A subject's rules are always set together as one bundle with one effect
  // — grouping by first-seen effect is a simplification, not a real merge.
  effect: ArchivePermissionEffect;
};

type FolderSharingPanelProps = {
  locale: string;
  entityKind?: "folder" | "item";
  ownerUserId: string | null;
  currentUserId?: string;
  // The viewer's own profile picture, for their "You" row (they aren't in
  // `coworkers`).
  currentUserAvatarUrl?: string | null;
  permissionRules: ArchivePermissionRule[];
  defaultAccess?: FolderDefaultAccessRow[];
  coworkers: ArchiveCoworker[];
  // Shareable groups (ArchiveRoles — see ArchiveRolesPanel.tsx). Sharing is
  // live: members get access from their own Archive role, and people added
  // to the group later get it too (lib/docArchive/groupLevelRoles.ts).
  roles: ArchiveRoleOption[];
  // True once an Admin has been removed here (or on an ancestor): the Admin
  // list is fixed and Admins added to the app later don't get access
  // automatically (lib/docArchive/adminDefaultAccess.ts).
  adminDefaultFrozen?: boolean;
  sharing: boolean;
  shareError: string;
  revokingSubject: string | null;
  // No `actions` param — capability is never chosen on the client; only
  // `alsoManageSharing` is an explicit owner choice.
  onGrant: (subjectType: ArchivePermissionSubjectType, subjectId: string) => Promise<boolean>;
  // `restore` lifts a block (server re-adds an Admin to a frozen list).
  onRevoke: (
    subjectType: ArchivePermissionSubjectType,
    subjectId: string,
    actions: ArchivePermissionAction[],
    options?: { restore?: boolean },
  ) => void;
  onRemoveDefaultAccess?: (userId: string) => Promise<boolean>;
  // People who only have access because a parent folder shares it with
  // them (see inheritedAccess.ts) — shown in People and groups so the list
  // matches who can actually open it.
  inheritedAccess?: InheritedAccessRow[];
  // Everyone with effective access however they got it — never offered in
  // "Add access" again.
  usersWithAccess?: Set<string>;
  // Blocks one person on this target only (a user deny) — how inherited
  // access is removed, since the grant itself lives on the parent folder.
  onBlockUser?: (userId: string) => Promise<boolean>;
};

function tr(locale: string, en: string, nb: string) {
  return locale === "nb" ? nb : en;
}

function baseLabel(base: GrantBase, locale: string) {
  if (base === "view") return tr(locale, "Can view", "Kan se");
  if (base === "edit") return tr(locale, "Can edit", "Kan redigere");
  return tr(locale, "Custom", "Tilpasset");
}

function withSharingLabel(base: GrantBase, locale: string) {
  if (base === "view") return tr(locale, "Can view & manage sharing", "Kan se og administrere deling");
  return tr(locale, "Can edit & manage sharing", "Kan redigere og administrere deling");
}

// ---------- small presentational pieces ----------

export function Chip({ children, tone = "neutral", title }: { children: ReactNode; tone?: "neutral" | "blue" | "red" | "amber"; title?: string }) {
  const toneClass = {
    neutral: "bg-black/5 text-textColorSecond",
    blue: "bg-logoblue/10 text-logoblue",
    red: "bg-red-50 text-red-700",
    amber: "bg-amber-50 text-amber-700",
  }[tone];
  return (
    <span title={title} className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium ${toneClass}`}>
      {children}
    </span>
  );
}

// Profile picture when the person has one (the same image User Management
// and the sidebar show), otherwise initials. object-contain on white, like
// the sidebar, since many of these are logos rather than photos.
export function Avatar({
  label,
  isGroup = false,
  imageUrl = null,
  size = "md",
}: {
  label: string;
  isGroup?: boolean;
  imageUrl?: string | null;
  size?: "sm" | "md";
}) {
  const [failed, setFailed] = useState(false);
  const sizeClass = size === "sm" ? "h-7 w-7" : "h-9 w-9";

  if (imageUrl && !isGroup && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- signed/redirecting logo URL, same as Sidebar.tsx
      <img
        src={imageUrl}
        alt=""
        onError={() => setFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full border border-lineSecondary bg-white object-contain p-0.5`}
      />
    );
  }

  return (
    <span className={`grid ${sizeClass} shrink-0 place-items-center rounded-full bg-logoblue/10 text-xs font-semibold text-logoblue`}>
      {isGroup ? <GroupIcon className="h-4 w-4" /> : initialsFor(label)}
    </span>
  );
}

function UserIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}

function GroupIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
    </svg>
  );
}

export function LockIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function DotsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4.5 w-4.5" aria-hidden="true">
      <circle cx="12" cy="5" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="12" cy="19" r="1.75" />
    </svg>
  );
}

type MenuEntry = { label: string; onSelect: () => void; danger?: boolean; disabled?: boolean };

// Kebab button + dropdown for a table row's secondary actions.
function RowMenu({ entries, label }: { entries: MenuEntry[]; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  return (
    <div ref={ref} className="relative flex justify-end">
      <button
        type="button"
        className="grid h-8 w-8 place-items-center rounded-full text-textcolor transition-colors hover:bg-black/5"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        title={label}
        aria-expanded={open}
      >
        <DotsIcon />
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+4px)] z-20 w-52 overflow-hidden rounded-xl border border-lineSecondary bg-white py-1 shadow-lg">
          {entries.map((entry) => (
            <button
              key={entry.label}
              type="button"
              disabled={entry.disabled}
              className={`block w-full px-4 py-2 text-left text-sm transition-colors hover:bg-linePrimary disabled:opacity-40 ${
                entry.danger ? "text-red-600" : "text-textcolor"
              }`}
              onClick={() => {
                setOpen(false);
                entry.onSelect();
              }}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type PickerOption = { id: string; label: string; sublabel?: string; imageUrl?: string | null; isGroup?: boolean };

// Search input with a filtered dropdown of matches — the mockup's "Search
// coworkers by name or email" field.
export function SearchPicker({
  options,
  selectedId,
  onSelect,
  placeholder,
  emptyMessage,
  disabled,
}: {
  options: PickerOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  placeholder: string;
  emptyMessage: string;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find((o) => o.id === selectedId) ?? null;

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const needle = query.trim().toLowerCase();
  const matches = needle
    ? options.filter((o) => o.label.toLowerCase().includes(needle) || o.sublabel?.toLowerCase().includes(needle))
    : options;

  return (
    <div ref={ref} className="relative min-w-0 flex-1">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-textColorThird">
        <SearchIcon />
      </span>
      {/* type="search" + autoComplete="off" + a non-identity name: keeps
          Chrome from offering saved emails/addresses here (the "email" in
          the placeholder otherwise triggers its address autofill). */}
      <input
        type="search"
        name="archive-share-search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        data-1p-ignore
        data-lpignore="true"
        className="customInput h-11 w-full pl-9! [&::-webkit-search-cancel-button]:hidden"
        placeholder={placeholder}
        value={open ? query : selected?.label ?? query}
        onFocus={() => {
          setOpen(true);
          setQuery("");
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          if (selectedId) onSelect("");
        }}
        disabled={disabled}
      />
      {open && (
        <div id={listId} role="listbox" className="absolute left-0 right-0 top-[calc(100%+4px)] z-20 max-h-64 overflow-auto rounded-xl border border-lineSecondary bg-white py-1 shadow-lg">
          {matches.length === 0 ? (
            <p className="px-4 py-2 text-sm text-textColorThird">{emptyMessage}</p>
          ) : (
            matches.map((option) => (
              <button
                key={option.id}
                type="button"
                className="flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-linePrimary"
                onClick={() => {
                  onSelect(option.id);
                  setQuery("");
                  setOpen(false);
                }}
              >
                <Avatar label={option.label} imageUrl={option.imageUrl} isGroup={option.isGroup} size="sm" />
                <span className="min-w-0 truncate text-sm font-medium text-textcolor">{option.label}</span>
                {option.sublabel && <span className="ml-auto shrink-0 text-xs text-textColorThird">{option.sublabel}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function AccessTable({ children }: { children: ReactNode }) {
  return <div className="overflow-visible rounded-xl border border-lineSecondary">{children}</div>;
}

const ROW_GRID = "grid grid-cols-[minmax(0,1fr)_auto_2.5rem] items-center gap-3 px-4 sm:grid-cols-[minmax(0,1fr)_16rem_2.5rem]";

function AccessTableHeader({ locale }: { locale: string }) {
  return (
    <div className={`${ROW_GRID} rounded-t-xl bg-black/2 py-2.5 text-sm font-medium text-textColorSecond`}>
      <span>{tr(locale, "Name", "Navn")}</span>
      <span>{tr(locale, "Access", "Tilgang")}</span>
      <span />
    </div>
  );
}

function AccessRow({ avatar, name, tag, access, menu }: { avatar: ReactNode; name: string; tag?: ReactNode; access: ReactNode; menu?: ReactNode }) {
  return (
    <div className={`${ROW_GRID} border-t border-lineSecondary py-2.5`}>
      <div className="flex min-w-0 items-center gap-3">
        {avatar}
        <span className="min-w-0 truncate font-medium text-textcolor">{name}</span>
        {tag}
      </div>
      <div className="min-w-0">{access}</div>
      <div className="flex justify-end">{menu}</div>
    </div>
  );
}

// ---------- panel ----------

// Folder/item sharing, laid out like a typical "share" dialog: an
// "Add access" form (coworker or group search + access choice), a
// People-and-groups table (owner, direct grants, group grants) with a
// per-row access dropdown and a kebab for remove/restore, and a separate
// Company-admins table for access that comes from the company default.
export function FolderSharingPanel({
  locale,
  entityKind = "folder",
  ownerUserId,
  currentUserId,
  currentUserAvatarUrl = null,
  permissionRules,
  defaultAccess,
  coworkers,
  roles,
  adminDefaultFrozen = false,
  sharing,
  shareError,
  revokingSubject,
  onGrant,
  onRevoke,
  onRemoveDefaultAccess,
  inheritedAccess = [],
  usersWithAccess,
  onBlockUser,
}: FolderSharingPanelProps) {
  const [showGrant, setShowGrant] = useState(false);
  const [shareTargetType, setShareTargetType] = useState<ArchivePermissionSubjectType>("user");
  const [shareUserId, setShareUserId] = useState("");
  const [shareRoleId, setShareRoleId] = useState("");
  const [busySubject, setBusySubject] = useState<string | null>(null);

  async function handleSubmitGrant() {
    const subjectId = shareTargetType === "role" ? shareRoleId : shareUserId;
    if (!subjectId) return;
    const ok = await onGrant(shareTargetType, subjectId);
    if (ok) {
      setShareUserId("");
      setShareRoleId("");
    }
  }

  async function handleBlockInherited(userId: string) {
    if (!onBlockUser) return;
    const message =
      entityKind === "item"
        ? tr(locale, "Remove this person from this item?\n\nThey keep their access to the parent folder.", "Fjerne denne personen fra dette elementet?\n\nDe beholder tilgangen til overordnet mappe.")
        : tr(locale, "Remove this person from this folder and everything inside it?\n\nThey keep their access to the parent folder.", "Fjerne denne personen fra denne mappen og alt inni den?\n\nDe beholder tilgangen til overordnet mappe.");
    if (!confirm(message)) return;
    try {
      setBusySubject(userId);
      await onBlockUser(userId);
    } finally {
      setBusySubject(null);
    }
  }

  async function handleRemoveDefaultAccess(userId: string) {
    if (!onRemoveDefaultAccess) return;
    const message = adminDefaultFrozen
      ? tr(locale, "Remove this admin's access?", "Fjerne denne administratorens tilgang?")
      : entityKind === "item"
        ? tr(locale, "Remove this admin's access?\n\nThis item's admin list will then be fixed: admins added to the app later won't get access to it automatically.", "Fjerne denne administratorens tilgang?\n\nAdministratorlisten for dette elementet blir da låst: administratorer som legges til senere får ikke tilgang automatisk.")
        : tr(locale, "Remove this admin's access?\n\nThis folder's admin list will then be fixed: admins added to the app later won't get access to it (or anything inside it) automatically.", "Fjerne denne administratorens tilgang?\n\nAdministratorlisten for denne mappen blir da låst: administratorer som legges til senere får ikke tilgang til den (eller innholdet) automatisk.");
    if (!confirm(message)) return;
    try {
      setBusySubject(userId);
      await onRemoveDefaultAccess(userId);
    } finally {
      setBusySubject(null);
    }
  }

  const subjectMap = new Map<string, SharedSubject>();
  for (const rule of permissionRules) {
    if (rule.subjectType === "user" && (rule.subjectId === currentUserId || rule.subjectId === ownerUserId)) continue;
    const key = `${rule.subjectType}:${rule.subjectId}`;
    const existing = subjectMap.get(key);
    if (existing) existing.actions.push(rule.action);
    else subjectMap.set(key, { subjectType: rule.subjectType, subjectId: rule.subjectId, actions: [rule.action], effect: rule.effect });
  }

  const coworkerById = new Map(coworkers.map((c) => [c.userId, c]));
  const roleById = new Map(roles.map((r) => [r.id, r]));

  // Every Admin can manage sharing, but only the owner may affect another
  // Admin (or a whole group, which can contain Admins) — mirrored from the
  // server rule in lib/docArchive/sharingGuard.ts so those rows show a lock
  // instead of controls that would just 403.
  const isOwner = Boolean(ownerUserId) && currentUserId === ownerUserId;
  const isAdminUser = (userId: string) => coworkerById.get(userId)?.archiveLevel === "ADMIN";
  const canAffect = (subjectType: ArchivePermissionSubjectType, subjectId: string) =>
    isOwner || (subjectType === "user" && subjectId !== ownerUserId && !isAdminUser(subjectId));
  const protectedTitle = tr(locale, "Only the owner can change an admin's access", "Bare eieren kan endre en administrators tilgang");
  const protectedMark = (
    <span className="grid h-8 w-8 place-items-center text-textColorThird" title={protectedTitle}>
      <LockIcon className="h-4.5 w-4.5" />
    </span>
  );

  const subjects = Array.from(subjectMap.values());
  // Admins' own rows live in the Company admins table, not People and
  // groups: blocked Admins always, and — once the Admin list is frozen — the
  // explicit grants that make up that fixed list.
  const isAdminTableSubject = (s: SharedSubject) =>
    s.subjectType === "user" && isAdminUser(s.subjectId) && (s.effect === "deny" || adminDefaultFrozen);
  const userSubjects = subjects.filter((s) => s.subjectType === "user" && !isAdminTableSubject(s));
  const adminTableSubjects = subjects.filter(isAdminTableSubject);
  const roleSubjects = subjects.filter((s) => s.subjectType === "role");

  // Excludes anyone who already has access however they got it (owner,
  // direct/blocked row, or the company default) — offering them would
  // duplicate access or, for someone blocked, re-grant it through a side
  // door instead of "Restore access".
  const defaultAccessUserIds = new Set((defaultAccess ?? []).map((row) => row.userId));
  const shareableCoworkers = coworkers.filter(
    (c) =>
      c.userId !== ownerUserId &&
      !subjectMap.has(`user:${c.userId}`) &&
      !defaultAccessUserIds.has(c.userId) &&
      !usersWithAccess?.has(c.userId) &&
      (isOwner || c.archiveLevel !== "ADMIN"),
  );
  const shareableRoles = roles.filter((r) => !subjectMap.has(`role:${r.id}`));

  function avatarFor(userId: string) {
    return userId === currentUserId ? currentUserAvatarUrl : (coworkerById.get(userId)?.avatarUrl ?? null);
  }

  function labelForUser(userId: string) {
    if (userId === currentUserId) return tr(locale, "You", "Deg");
    const coworker = coworkerById.get(userId);
    return coworker?.username || coworker?.email || userId;
  }

  const defaultAccessRows = (defaultAccess ?? []).filter((row) => row.userId !== ownerUserId);
  const isItem = entityKind === "item";


  function renderAccess(subject: SharedSubject) {
    if (subject.effect === "deny") {
      return (
        <Chip tone="red" title={isItem ? tr(locale, "Explicitly blocked from this item.", "Eksplisitt fjernet fra dette elementet.") : tr(locale, "Explicitly blocked from this folder and everything inside it.", "Eksplisitt fjernet fra denne mappen og alt inni den.")}>
          {tr(locale, "Blocked", "Fjernet")}
        </Chip>
      );
    }
    const { base } = describeGrant(subject.actions);
    if (subject.subjectType === "role" && base !== "custom") return renderGroupAccess(base);
    // Admins always have sharing rights (from their role), Viewers never.
    if (base === "custom") return <Chip tone="amber">{baseLabel(base, locale)}</Chip>;
    return <Chip>{isAdminUser(subject.subjectId) ? withSharingLabel("edit", locale) : baseLabel(base, locale)}</Chip>;
  }
  // A live group: Admins in it get full access, Viewers can view. Only the
  // owner shares the Admin half — a non-owner's share is Viewers-only (base view).
  function renderGroupAccess(base: GrantBase) {
    const title = tr(locale, "Admins in the group can edit and manage sharing, viewers can view. New members get access automatically.", "Administratorer i gruppen kan redigere og dele, seere kan se. Nye medlemmer får tilgang automatisk.");
    return (
      <Chip title={title}>
        {base === "view" ? tr(locale, "Viewers in group", "Seere i gruppen") : tr(locale, "By member role", "Etter medlemsrolle")}
      </Chip>
    );
  }

  function renderMenu(subject: SharedSubject) {
    if (!canAffect(subject.subjectType, subject.subjectId)) return protectedMark;
    const blocked = subject.effect === "deny";
    return (
      <RowMenu
        label={tr(locale, "More actions", "Flere handlinger")}
        entries={[
          {
            label: blocked ? tr(locale, "Restore access", "Gjenopprett tilgang") : tr(locale, "Remove access", "Fjern tilgang"),
            danger: !blocked,
            disabled: revokingSubject === subject.subjectId,
            onSelect: () => onRevoke(subject.subjectType, subject.subjectId, subject.actions, { restore: blocked }),
          },
        ]}
      />
    );
  }

  function renderRemoveAdminMenu(userId: string) {
    return (
      <RowMenu
        label={tr(locale, "More actions", "Flere handlinger")}
        entries={[
          {
            label: isItem ? tr(locale, "Remove from this item", "Fjern fra dette elementet") : tr(locale, "Remove from this folder", "Fjern fra denne mappen"),
            danger: true,
            disabled: !onRemoveDefaultAccess || busySubject === userId,
            onSelect: () => void handleRemoveDefaultAccess(userId),
          },
        ]}
      />
    );
  }

  // Owner and anyone with their own rule here already have a row.
  const inheritedRows = inheritedAccess.filter(
    (row) => row.userId !== ownerUserId && !subjectMap.has(`user:${row.userId}`),
  );

  function renderInheritedAccess(row: InheritedAccessRow) {
    const title = tr(locale, "Has access through a parent folder.", "Har tilgang gjennom en overordnet mappe.");
    if (row.source === "group") {
      const groupName = (row.groupRoleId && roleById.get(row.groupRoleId)?.name) || tr(locale, "a group", "en gruppe");
      return <Chip title={title}>{tr(locale, `From parent folder (${groupName})`, `Fra overordnet mappe (${groupName})`)}</Chip>;
    }
    return <Chip title={title}>{tr(locale, "From parent folder", "Fra overordnet mappe")}</Chip>;
  }

  function renderInheritedMenu(userId: string) {
    if (userId === currentUserId) return null;
    if (!canAffect("user", userId)) return protectedMark;
    return (
      <RowMenu
        label={tr(locale, "More actions", "Flere handlinger")}
        entries={[
          {
            label: isItem ? tr(locale, "Remove from this item", "Fjern fra dette elementet") : tr(locale, "Remove from this folder", "Fjern fra denne mappen"),
            danger: true,
            disabled: !onBlockUser || busySubject === userId,
            onSelect: () => void handleBlockInherited(userId),
          },
        ]}
      />
    );
  }

  const peopleRowCount = (ownerUserId ? 1 : 0) + userSubjects.length + roleSubjects.length + inheritedRows.length;

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-textcolor sm:text-3xl">{isItem ? tr(locale, "Item access", "Tilgang til element") : tr(locale, "Folder access", "Tilgang til mappe")}</h2>
          <p className="mt-1 text-textColorSecond">
            {isItem
              ? tr(locale, "Manage who can see this item.", "Administrer hvem som kan se dette elementet.")
              : tr(locale, "Manage who can see this folder and everything inside it.", "Administrer hvem som kan se denne mappen og alt inni den.")}
          </p>
        </div>
        <button type="button" className="customButtonEnabled flex h-11 items-center gap-2 px-5" onClick={() => setShowGrant((v) => !v)} aria-expanded={showGrant}>
          <span className="text-xl leading-none">{showGrant ? "×" : "+"}</span>
          {showGrant ? tr(locale, "Close", "Lukk") : tr(locale, "Add access", "Legg til tilgang")}
        </button>
      </div>

      {showGrant && (
        <div className="grid gap-4 rounded-xl border border-lineSecondary bg-black/2 p-4 sm:p-5">
          {roles.length > 0 && (
            <div className="inline-flex w-fit rounded-xl border border-lineSecondary bg-white p-1">
              {(
                [
                  { type: "user", label: tr(locale, "Coworker", "Kollega"), icon: <UserIcon /> },
                  { type: "role", label: tr(locale, "Group", "Gruppe"), icon: <GroupIcon /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.type}
                  type="button"
                  disabled={sharing}
                  onClick={() => setShareTargetType(tab.type)}
                  className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
                    shareTargetType === tab.type ? "bg-logoblue/10 text-logoblue" : "text-textcolor hover:bg-black/5"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row">
            {shareTargetType === "role" ? (
              <SearchPicker
                key="role"
                options={shareableRoles.map((r) => ({ id: r.id, label: r.name, isGroup: true }))}
                selectedId={shareRoleId}
                onSelect={setShareRoleId}
                placeholder={tr(locale, "Search groups", "Søk etter grupper")}
                emptyMessage={tr(locale, "No groups found", "Ingen grupper funnet")}
                disabled={sharing}
              />
            ) : (
              <SearchPicker
                key="user"
                options={shareableCoworkers.map((c) => ({
                  id: c.userId,
                  label: c.username || c.email,
                  imageUrl: c.avatarUrl ?? null,
                  sublabel: c.username ? c.email : undefined,
                }))}
                selectedId={shareUserId}
                onSelect={setShareUserId}
                placeholder={tr(locale, "Search coworkers by name or email", "Søk etter kolleger med navn eller e-post")}
                emptyMessage={tr(locale, "No coworkers found", "Ingen kolleger funnet")}
                disabled={sharing}
              />
            )}


            <button
              type="button"
              className="customButtonEnabled h-11 shrink-0 px-6"
              onClick={() => void handleSubmitGrant()}
              disabled={sharing || (shareTargetType === "role" ? !shareRoleId : !shareUserId)}
            >
              {sharing ? tr(locale, "Granting...", "Gir tilgang...") : tr(locale, "Grant access", "Gi tilgang")}
            </button>
          </div>

          <p className="text-xs text-textColorThird">
            {shareTargetType === "role"
              ? isOwner
                ? tr(locale, "Each member gets access from their Archive role (Admin → can edit, Viewer → can view). People added to the group later get access automatically.", "Hvert medlem får tilgang fra arkivrollen (administrator → kan redigere, seer → kan se). Personer som legges til i gruppen senere får tilgang automatisk.")
                : tr(locale, "Viewers in the group get view access, including people added later. Admins in the group are skipped — they already have access, and only the owner can change an admin's access.", "Seere i gruppen får lesetilgang, også de som legges til senere. Administratorer i gruppen hoppes over — de har allerede tilgang, og bare eieren kan endre en administrators tilgang.")
              : tr(locale, "The access level comes from the coworker's Archive role (Admin → can edit, Viewer → can view).", "Tilgangsnivået kommer fra kollegaens arkivrolle (administrator → kan redigere, seer → kan se).")}
          </p>

          {shareError && <p className="text-sm font-medium text-red-600">{shareError}</p>}
        </div>
      )}

      {!showGrant && shareError && <p className="text-sm font-medium text-red-600">{shareError}</p>}

      <section>
        <h3 className="mb-3 text-lg font-bold text-textcolor">{tr(locale, "People and groups", "Personer og grupper")}</h3>
        {/* Empty state is plain text; the table only appears once it has rows. */}
        {peopleRowCount === 0 ? (
          <p className="text-sm text-textColorThird">{tr(locale, "Nobody has been given access yet.", "Ingen har fått tilgang ennå.")}</p>
        ) : (
        <AccessTable>
          <AccessTableHeader locale={locale} />
          {ownerUserId && (
            <AccessRow
              avatar={<Avatar label={labelForUser(ownerUserId)} imageUrl={avatarFor(ownerUserId)} />}
              name={labelForUser(ownerUserId)}
              access={
                <Chip tone="blue" title={isItem ? tr(locale, "Created this item and always has full access.", "Opprettet dette elementet og har alltid full tilgang.") : tr(locale, "Created this folder and always has full access.", "Opprettet denne mappen og har alltid full tilgang.")}>
                  {tr(locale, "Owner", "Eier")}
                </Chip>
              }
              menu={
                <span className="grid h-8 w-8 place-items-center text-textColorSecond" title={tr(locale, "The owner's access can't be changed", "Eierens tilgang kan ikke endres")}>
                  <LockIcon className="h-4.5 w-4.5" />
                </span>
              }
            />
          )}
          {userSubjects.map((subject) => (
            <AccessRow
              key={`user:${subject.subjectId}`}
              avatar={<Avatar label={labelForUser(subject.subjectId)} imageUrl={avatarFor(subject.subjectId)} />}
              name={labelForUser(subject.subjectId)}
              access={renderAccess(subject)}
              menu={renderMenu(subject)}
            />
          ))}
          {inheritedRows.map((row) => (
            <AccessRow
              key={`inherited:${row.userId}`}
              avatar={<Avatar label={labelForUser(row.userId)} imageUrl={avatarFor(row.userId)} />}
              name={labelForUser(row.userId)}
              access={renderInheritedAccess(row)}
              menu={renderInheritedMenu(row.userId)}
            />
          ))}
          {roleSubjects.map((subject) => {
            const name = roleById.get(subject.subjectId)?.name ?? subject.subjectId;
            return (
              <AccessRow
                key={`role:${subject.subjectId}`}
                avatar={<Avatar label={name} isGroup />}
                name={name}
                tag={<Chip>{tr(locale, "Group", "Gruppe")}</Chip>}
                access={renderAccess(subject)}
                menu={renderMenu(subject)}
              />
            );
          })}
        </AccessTable>
        )}
      </section>

      {(defaultAccessRows.length > 0 || adminTableSubjects.length > 0 || adminDefaultFrozen) && (
        <section>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-textcolor">{tr(locale, "Company admins", "Firmaets administratorer")}</h3>
            {adminDefaultFrozen && <Chip tone="amber">{tr(locale, "Fixed list", "Låst liste")}</Chip>}
          </div>
          <p className="mb-3 text-sm text-textColorSecond">
            {adminDefaultFrozen
              ? isItem
                ? tr(locale, "An admin was removed here, so this item's admin list is fixed: admins added to the app later don't get access automatically.", "En administrator ble fjernet her, så administratorlisten er låst: administratorer som legges til senere får ikke tilgang automatisk.")
                : tr(locale, "An admin was removed here, so this folder's admin list is fixed: admins added to the app later don't get access to it automatically.", "En administrator ble fjernet her, så administratorlisten er låst: administratorer som legges til senere får ikke tilgang automatisk.")
              : tr(locale, "All admins have access by default, including admins added to the app later. Removing one fixes the admin list here.", "Alle administratorer har tilgang som standard, også de som legges til senere. Fjerner du én, blir administratorlisten her låst.")}
          </p>
          {defaultAccessRows.length === 0 && adminTableSubjects.length === 0 ? (
            <p className="text-sm text-textColorThird">{tr(locale, "No admins have access here.", "Ingen administratorer har tilgang her.")}</p>
          ) : (
          <AccessTable>
            <AccessTableHeader locale={locale} />
            {defaultAccessRows.map((row) => (
              <AccessRow
                key={row.userId}
                avatar={<Avatar label={labelForUser(row.userId)} imageUrl={avatarFor(row.userId)} />}
                name={labelForUser(row.userId)}
                access={<Chip>{row.source === "admin-role" ? tr(locale, "Default access", "Standardtilgang") : tr(locale, "Default view access", "Standard lesetilgang")}</Chip>}
                menu={!isOwner ? protectedMark : renderRemoveAdminMenu(row.userId)}
              />
            ))}
            {adminTableSubjects.map((subject) => (
              <AccessRow
                key={subject.subjectId}
                avatar={<Avatar label={labelForUser(subject.subjectId)} imageUrl={avatarFor(subject.subjectId)} />}
                name={labelForUser(subject.subjectId)}
                access={subject.effect === "deny" ? renderAccess(subject) : <Chip>{tr(locale, "On fixed list", "På låst liste")}</Chip>}
                menu={!isOwner ? protectedMark : subject.effect === "deny" ? renderMenu(subject) : renderRemoveAdminMenu(subject.subjectId)}
              />
            ))}
          </AccessTable>
          )}
        </section>
      )}
    </div>
  );
}
