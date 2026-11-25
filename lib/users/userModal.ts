import React from "react";
import type { AppModule, DashboardSection, Role } from "@/lib/users/types";
import { ALL_MODULES, defaultAppAccessRows } from "@/lib/users/appAccessDefaults";
import { ALL_DASHBOARD_SECTIONS } from "@/lib/users/dashboardSections";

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
  provisionMode: UserProvisionMode;
  password: string;
  confirmPassword: string;
}

export interface UserModalProps {
  isOpen: boolean;
  formResetKey: string;
  onClose: () => void;
  onSave: (data: UserFormData) => void | Promise<void>;
  onToggleActive: () => void | Promise<void>;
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

export function buildInitialForm(source: UserFormSource): UserFormData {
  const role = (source.initialValueRole || "USER") as Role;

  return {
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
    dashboardSections:
      source.initialValueDashboardSections && source.initialValueDashboardSections.length > 0
        ? source.initialValueDashboardSections
        : ALL_DASHBOARD_SECTIONS.map((section) => ({ section, enabled: true })),
    provisionMode: "DIRECT_PASSWORD",
    password: "",
    confirmPassword: "",
  };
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

export function updateAppAccessModule(
  module: AppModule,
  patch: Partial<Pick<AppAccessFormRow, "enabled" | "level">>,
  setForm: React.Dispatch<React.SetStateAction<UserFormData>>,
) {
  setForm((prev) => ({
    ...prev,
    appAccess: prev.appAccess.map((row) =>
      row.module === module ? { ...row, ...patch } : row,
    ),
  }));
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
