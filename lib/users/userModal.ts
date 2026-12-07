import React from "react";
import type { AccountingSection, AppModule, DashboardSection, Role } from "@/lib/users/types";
import { ALL_MODULES, defaultAppAccessRows } from "@/lib/users/appAccessDefaults";
import {
  ALL_DASHBOARD_SECTIONS,
  isDashboardSectionAvailable,
  turnOffUnavailableSections,
  type DashboardSectionContext,
} from "@/lib/users/dashboardSections";
import { ALL_ACCOUNTING_SECTIONS } from "@/lib/users/accountingSections";
import { OWNER_ACCOUNTING_SECTIONS, OWNER_APP_ACCESS, OWNER_DASHBOARD_SECTIONS } from "@/lib/users/ownerAccess";

export type { Role };

export type UserProvisionMode = "DIRECT_PASSWORD" | "INVITE";

export type AppAccessFormRow = {
  module: AppModule;
  enabled: boolean;
  level: "VIEWER" | "ADMIN";
};

export type DashboardSectionFormRow = {
  section: DashboardSection;
  enabled: boolean;
};

export type AccountingSectionFormRow = {
  section: AccountingSection;
  enabled: boolean;
};

export interface UserFormData {
  username: string;
  email: string;
  warehouseEmail: string;
  phoneNumber: string;
  address: string;
  role: string;
  active: boolean;
  description: string;
  logoPath: string | null;
  logoFile: File | null;
  usernameDisplayColor: string;
  priceListIds: string[];
  // Free km override as typed; "" = use the price list's value.
  includedKm: string;
  appAccess: AppAccessFormRow[];
  dashboardSections: DashboardSectionFormRow[];
  accountingSections: AccountingSectionFormRow[];
  provisionMode: UserProvisionMode;
  password: string;
  confirmPassword: string;
}

export interface UserModalProps {
  isOpen: boolean;
  formResetKey: string;
  onClose: () => void;
  onSave: (data: UserFormData) => void | Promise<void>;
  initialValueUsername: string;
  initialValueEmail: string;
  initialValueWarehouseEmail?: string;
  initialValuePhoneNumber: string;
  initialValueAddress: string;
  // Read-only: when set, the address field displays this address's name and
  // can't be edited here — assignment happens on the pickup-addresses
  // settings page, not in this modal.
  initialValueMainPickupAddress?: { id: string; name: string; isActive: boolean } | null;
  initialValueDescription: string;
  initialValueLogoPath?: string | null;
  initialValueUsernameDisplayColor?: string | null;
  initialValueRole: string;
  initialValueActive: boolean;
  initialValueAppAccess?: AppAccessFormRow[];
  initialValueDashboardSections?: DashboardSectionFormRow[];
  initialValueAccountingSections?: AccountingSectionFormRow[];
  isOwner: boolean;
  isUmAdmin: boolean;
  targetRole: Role;
  priceLists?: { id: string; name: string }[];
  initialPriceListIds?: string[];
  initialValueIncludedKm?: number | null;
}

export type UserFormSource = Pick<
  UserModalProps,
  | "initialValueUsername"
  | "initialValueEmail"
  | "initialValueWarehouseEmail"
  | "initialValuePhoneNumber"
  | "initialValueAddress"
  | "initialValueDescription"
  | "initialValueLogoPath"
  | "initialValueUsernameDisplayColor"
  | "initialValueRole"
  | "initialValueActive"
  | "initialValueAppAccess"
  | "initialValueDashboardSections"
  | "initialValueAccountingSections"
  | "initialPriceListIds"
  | "initialValueIncludedKm"
>;

// The saved rows, one per module in ALL_MODULES order. A module the user has no saved row for (one added after the
// user was created, e.g. ACCOUNTING) is shown as off, which is what getModuleAccess reads a missing row as; without
// it the module wouldn't show at all, and saving would fail normalizeAppAccessInput's "every module" check.
function completeAppAccess(saved: AppAccessFormRow[], role: Role): AppAccessFormRow[] {
  const defaults = new Map(defaultAppAccessRows(role, []).map((r) => [r.module, r]));
  return ALL_MODULES.map((module) => saved.find((r) => r.module === module) ?? { module, enabled: false, level: defaults.get(module)?.level ?? "VIEWER" });
}

/**
 * The modal props the form starts from: every key of UserFormSource. The modal builds its form from this, so a new
 * saved value only needs adding to UserFormSource (listing the props by hand once left the saved sections out).
 */
export function formSourceOf(props: UserModalProps): UserFormSource {
  return {
    initialValueUsername: props.initialValueUsername,
    initialValueEmail: props.initialValueEmail,
    initialValueWarehouseEmail: props.initialValueWarehouseEmail,
    initialValuePhoneNumber: props.initialValuePhoneNumber,
    initialValueAddress: props.initialValueAddress,
    initialValueDescription: props.initialValueDescription,
    initialValueLogoPath: props.initialValueLogoPath,
    initialValueUsernameDisplayColor: props.initialValueUsernameDisplayColor,
    initialValueRole: props.initialValueRole,
    initialValueActive: props.initialValueActive,
    initialValueAppAccess: props.initialValueAppAccess,
    initialValueDashboardSections: props.initialValueDashboardSections,
    initialValueAccountingSections: props.initialValueAccountingSections,
    initialPriceListIds: props.initialPriceListIds,
    initialValueIncludedKm: props.initialValueIncludedKm,
  } satisfies Record<keyof UserFormSource, unknown>;
}

// Owners always have every app and section (lib/users/ownerAccess.ts), so an
// owner's form is always the full set, whatever was saved.
function withOwnerAccess(form: UserFormData): UserFormData {
  if (form.role !== "OWNER") return form;
  return {
    ...form,
    appAccess: OWNER_APP_ACCESS.map((row) => ({ ...row })),
    dashboardSections: OWNER_DASHBOARD_SECTIONS.map((row) => ({ ...row })),
    accountingSections: OWNER_ACCOUNTING_SECTIONS.map((row) => ({ ...row })),
  };
}

export function buildInitialForm(source: UserFormSource): UserFormData {
  const role = (source.initialValueRole || "USER") as Role;

  return withOwnerAccess({
    username: source.initialValueUsername ?? "",
    email: source.initialValueEmail ?? "",
    warehouseEmail: source.initialValueWarehouseEmail ?? "",
    phoneNumber: source.initialValuePhoneNumber ?? "",
    address: source.initialValueAddress ?? "",
    description: source.initialValueDescription ?? "",
    logoPath: source.initialValueLogoPath ?? null,
    logoFile: null,
    usernameDisplayColor: source.initialValueUsernameDisplayColor ?? "",
    role,
    active: source.initialValueActive,
    priceListIds: source.initialPriceListIds ?? [],
    includedKm:
      source.initialValueIncludedKm == null ? "" : String(source.initialValueIncludedKm),
    appAccess:
      source.initialValueAppAccess && source.initialValueAppAccess.length > 0
        ? completeAppAccess(source.initialValueAppAccess, role)
        : defaultAppAccessRows(role, []),
    // One row per section, a section without a saved row on (MembershipDashboardSection's default): the app-access
    // route only takes the full set.
    dashboardSections: ALL_DASHBOARD_SECTIONS.map((section) => ({
      section,
      enabled: source.initialValueDashboardSections?.find((r) => r.section === section)?.enabled ?? true,
    })),
    // One row per section; a section without a saved row is on.
    accountingSections: ALL_ACCOUNTING_SECTIONS.map((section) => ({
      section,
      enabled: source.initialValueAccountingSections?.find((r) => r.section === section)?.enabled ?? true,
    })),
    provisionMode: "DIRECT_PASSWORD",
    password: "",
    confirmPassword: "",
  });
}

// `isUmAdmin` is inclusive of Owner (an Owner always has full USER_MANAGEMENT
// authority regardless of their own appAccess row — see
// isUserManagementAdmin in lib/users/access.ts) — callers that need to
// distinguish "Owner" from "non-owner USER_MANAGEMENT/Admin" use
// isNonOwnerUmAdmin, which is the tier that's restricted to USER-role targets
// and Viewer-only grants (Booking excepted).
export function getPermissions(
  isOwner: boolean,
  isUmAdmin: boolean,
  targetRole: Role,
  isCreateMode: boolean,
) {
  const isNonOwnerUmAdmin = isUmAdmin && !isOwner;
  const isTargetOwner = targetRole === "OWNER";

  const canEditTarget = isCreateMode
    ? isUmAdmin
    : isOwner || (isNonOwnerUmAdmin && targetRole === "USER");

  const canToggleActive =
    !isCreateMode &&
    (isOwner ? !isTargetOwner : isNonOwnerUmAdmin && targetRole === "USER");

  return { isOwner, isUmAdmin, isNonOwnerUmAdmin, canEditTarget, canToggleActive };
}

// Shared by the Edit-user modal (canToggleActive above) and the Users list's
// row-level "Disable/Enable" menu action — same rule, same reason: Owner can
// touch anyone but another Owner, a non-owner USER_MANAGEMENT/Admin can only
// touch plain USER-role members, and a Viewer-tier actor can't touch anyone.
export function canManageTarget(isOwner: boolean, isNonOwnerUmAdmin: boolean, targetRole: Role): boolean {
  return isOwner ? targetRole !== "OWNER" : isNonOwnerUmAdmin && targetRole === "USER";
}

export function getSaveButtonLabel(
  isCreateMode: boolean,
  canEditTarget: boolean,
  provisionMode: UserProvisionMode,
) {
  if (isCreateMode) {
    return provisionMode === "INVITE" ? "Send Invite" : "Create User";
  }
  if (!canEditTarget) return "You cannot edit this user";
  return "Save Changes";
}

export function makeFieldUpdater(
  key:
    | "username"
    | "email"
    | "warehouseEmail"
    | "phoneNumber"
    | "description"
    | "password"
    | "confirmPassword",
  setForm: React.Dispatch<React.SetStateAction<UserFormData>>,
) {
  return (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
}

export function makeSelectUpdater(
  key: "role" | "provisionMode",
  setForm: React.Dispatch<React.SetStateAction<UserFormData>>,
) {
  return (e: React.ChangeEvent<HTMLSelectElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
}

export function togglePriceListId(
  priceListId: string,
  setForm: React.Dispatch<React.SetStateAction<UserFormData>>,
) {
  setForm((prev) => ({
    ...prev,
    priceListIds: prev.priceListIds.includes(priceListId)
      ? prev.priceListIds.filter((id) => id !== priceListId)
      : [...prev.priceListIds, priceListId],
  }));
}

// Only a plain user is a store in Booking: Subcontractor/Order creator,
// its price lists and included km. Owners and admins always have full
// Booking access on every price list, so none of that is shown for them.
export function hasBookingStoreOptions(role: string): boolean {
  return role === "USER";
}

function sectionContextOf(form: Pick<UserFormData, "role" | "appAccess">): DashboardSectionContext {
  return {
    role: form.role as Role,
    bookingEnabled: form.appAccess.find((row) => row.module === "BOOKING")?.enabled ?? false,
  };
}

// Whether a Dashboard "Visible sections" switch is offered at all for the
// person being edited — Conversations only with Booking on and an
// owner/admin role (lib/users/dashboardSections.ts).
export function isFormDashboardSectionAvailable(
  form: Pick<UserFormData, "role" | "appAccess">,
  section: DashboardSection,
): boolean {
  return isDashboardSectionAvailable(section, sectionContextOf(form));
}

// A module change; switching Booking off also switches Booking-dependent
// sections off, and they stay off when Booking is switched back on.
export function applyAppAccessChange(
  prev: UserFormData,
  module: AppModule,
  patch: Partial<Pick<AppAccessFormRow, "enabled" | "level">>,
): UserFormData {
  const next = {
    ...prev,
    appAccess: prev.appAccess.map((row) => (row.module === module ? { ...row, ...patch } : row)),
  };
  return withOwnerAccess({
    ...next,
    dashboardSections: turnOffUnavailableSections(next.dashboardSections, sectionContextOf(next)),
  });
}

// A company-role change. Access is independent of Role once a person exists —
// changing Role never silently overwrites their per-app grants. For a brand
// new user there's nothing to preserve yet, so the access matrix defaults
// from the new Role. Sections the new role can't have are switched off.
export function applyRoleChange(prev: UserFormData, nextRole: string, options: { isCreateMode: boolean }): UserFormData {
  const next = {
    ...prev,
    role: nextRole,
    appAccess: options.isCreateMode ? defaultAppAccessRows(nextRole as Role, []) : prev.appAccess,
  };
  return withOwnerAccess({
    ...next,
    dashboardSections: turnOffUnavailableSections(next.dashboardSections, sectionContextOf(next)),
  });
}

export function updateAppAccessModule(
  module: AppModule,
  patch: Partial<Pick<AppAccessFormRow, "enabled" | "level">>,
  setForm: React.Dispatch<React.SetStateAction<UserFormData>>,
) {
  setForm((prev) => applyAppAccessChange(prev, module, patch));
}

export function toggleDashboardSection(
  section: DashboardSection,
  setForm: React.Dispatch<React.SetStateAction<UserFormData>>,
) {
  setForm((prev) => ({
    ...prev,
    dashboardSections: prev.dashboardSections.map((row) =>
      row.section === section ? { ...row, enabled: !row.enabled } : row,
    ),
  }));
}

export function toggleAccountingSection(
  section: AccountingSection,
  setForm: React.Dispatch<React.SetStateAction<UserFormData>>,
) {
  setForm((prev) => ({
    ...prev,
    accountingSections: prev.accountingSections.map((row) =>
      row.section === section ? { ...row, enabled: !row.enabled } : row,
    ),
  }));
}
