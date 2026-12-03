import type { ActiveMembership } from "@/lib/auth/membership";

// ─── Re-exported from auth — single source of truth ──────────────────────────

export type Role = ActiveMembership["role"];
export type AppPermission = "BOOKING_VIEW" | "BOOKING_CREATE" | "ARCHIVE_VIEW";
export type AppModuleAccess = ActiveMembership["appAccess"][number];
export type AppModule = AppModuleAccess["module"];
export type DashboardSectionAccess = ActiveMembership["dashboardSections"][number];
export type DashboardSection = DashboardSectionAccess["section"];
export type AccountingSection = "FINANCE" | "INSURANCE" | "NOTES";

// ─── Status enums ─────────────────────────────────────────────────────────────

export type UserStatus = "ACTIVE" | "DISABLED";
export type MembershipStatus = "ACTIVE" | "DISABLED" | "INVITED";
export type PriceList = "DEFAULT" | "POWER";

// ─── Domain shapes ────────────────────────────────────────────────────────────

export type MembershipUser = {
  id: string;
  email: string;
  username: string | null;
  phoneNumber: string | null;
  address: string | null;
  description: string | null;
  logoPath: string | null;
  usernameDisplayColor: string | null;
  status: UserStatus;
  mainPickupAddressId: string | null;
  mainPickupAddress: { id: string; name: string; isActive: boolean } | null;
};

export type Membership = {
  id: string;
  role: Role;
  status: MembershipStatus;
  createdAt: string;
  isOnline?: boolean;
  lastSeenAt?: string | null;
  user: MembershipUser;
  priceListIds: string[];
  warehouseEmail: string | null;
  // Free km override; null = the price list's value (resolveIncludedKm).
  includedKm: number | null;
  permissions: { permission: AppPermission }[];
  appAccess: AppModuleAccess[];
  dashboardSections: DashboardSectionAccess[];
  // Missing row = on (lib/users/accountingSections.ts).
  accountingSections?: { section: AccountingSection; enabled: boolean }[];
};

export type PendingInvite = {
  id: string;
  email: string;
  role: Role;
  status: "PENDING";
  createdAt: string;
  expiresAt: string;
  username: string | null;
  phoneNumber: string | null;
  description: string | null;
};

export type UserOption = {
  id: string;
  name: string;
  email: string;
  address?: string;
  // Order creators only: free km override; null = the price list's value
  // (resolveIncludedKm).
  includedKm?: number | null;
  mainPickupAddress?: {
    id: string;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
  } | null;
  // Global main return to gjenvinning; only set for stores (users with a
  // main pickup address). Preferred over mainPickupAddress as the default
  // return address.
  mainReturnAddress?: {
    id: string;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
  } | null;
};
