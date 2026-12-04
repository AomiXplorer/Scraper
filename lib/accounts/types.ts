/**
 * Shared account model for the Aomi API platform.
 * Stored in Upstash Redis under the existing `scr:` namespace.
 */

import type { BillingEntitlement } from "@/lib/billing/types";

export type UserRole = "free" | "premium" | "admin";

export const USER_ROLES: readonly UserRole[] = ["free", "premium", "admin"] as const;

export const ROLE_LABELS: Record<UserRole, string> = { free: "Free", premium: "Premium", admin: "Admin" };

/** Admin: platform owner. Premium: paid tier, unlocks premium endpoints. Free: default. */
export function isAdminRole(role: UserRole | null | undefined): boolean {
  return role === "admin";
}

/** Premium and admin both clear the premium endpoint gate. */
export function hasPremiumRole(role: UserRole | null | undefined): boolean {
  return role === "premium" || role === "admin";
}

export function normalizeRole(value: unknown): UserRole {
  if (value === "admin") return "admin";
  if (value === "premium") return "premium";
  // Legacy rows stored "user" for everyone who was not an admin.
  return "free";
}
export type UserStatus = "active" | "disabled";

export interface UserRow {
  id: string;
  username: string;
  username_lower: string;
  email: string;
  email_lower: string;
  password_hash: string;
  role: UserRole;
  status: UserStatus;
  /** Daily request quota. null = unlimited (admin only). */
  quota_limit: number | null;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
  /** Set when an env super-admin promoted or demoted the account. */
  role_updated_at?: string | null;
  billing?: BillingEntitlement;
  billing_pending_order_id?: string;
}

export type PublicUser = Omit<UserRow, "password_hash" | "username_lower" | "email_lower">;

export type KeyType = "free" | "premium";
export type KeyStatus = "active" | "revoked";

export interface ApiKeyRecord {
  id: string;
  /** null for legacy keys issued before accounts existed (full access, owner keys). */
  user_id: string | null;
  name: string;
  key_hash: string;
  prefix: string;
  /** free = free endpoints only, premium = free + premium endpoints. */
  type: KeyType;
  status: KeyStatus;
  /** ISO date or null for lifetime. */
  expires_at: string | null;
  rate_limit: number;
  active: boolean;
  created_at: string;
  updated_at?: string;
  last_used_at: string | null;
  last_used_ip?: string | null;
  created_by?: string | null;
  /** Legacy rows from the previous key system. */
  scopes?: string[] | null;
}

/** What the dashboard and admin tables render: derived status, never the secret. */
export type KeyView = Omit<ApiKeyRecord, "key_hash"> & {
  derived_status: "active" | "revoked" | "expired";
  masked: string;
  owner_username?: string | null;
  owner_email?: string | null;
};

export type EndpointAccess = "free" | "premium" | "limited" | "disabled";

export interface EndpointConfig {
  endpoint_id: string;
  access: EndpointAccess;
  /** false hides the endpoint from the API (503 for callers). */
  enabled: boolean;
  /** For access = limited: per-user daily cap. null = fall back to the default. */
  daily_limit: number | null;
  /** Optional documentation overrides; null = use the value from the catalog. */
  description?: string | null;
  doc_category?: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface SessionRecord {
  id: string;
  user_id: string;
  created_at: string;
  expires_at: string;
  ip_hash: string | null;
  user_agent: string | null;
}

export interface QuotaSnapshot {
  /** null = unlimited. */
  limit: number | null;
  used: number;
  remaining: number | null;
  reset_at: string | null;
  period?: "day" | "package";
}

export interface AccessGrant {
  authenticated: boolean;
  userId: string | null;
  username: string | null;
  keyId: string | null;
  keyPrefix: string | null;
  keyType: KeyType | null;
  /** Per-minute request limit for this caller. */
  rateLimit: number;
  quota: QuotaSnapshot | null;
  endpointAccess: EndpointAccess;
  endpointId: string;
  endpointDailyLimit: number | null;
}

export const DEFAULT_DAILY_QUOTA = 100;
export const DEFAULT_LIMITED_DAILY_CAP = 50;
export const DEFAULT_KEY_RATE_LIMIT = 240;
export const ANON_RATE_LIMIT = Number(process.env.ANON_RATE_LIMIT ?? 40);

export const QUOTA_CHOICES = [100, 500, 1000, 5000] as const;
export const EXPIRY_CHOICES = [1, 7, 30, 90, 180, 365] as const;

export function isPremiumUsable(record: ApiKeyRecord, now = Date.now()): boolean {
  if (record.status !== "active" || !record.active) return false;
  if (!record.expires_at) return true;
  const expiry = Date.parse(record.expires_at);
  return Number.isFinite(expiry) && expiry > now;
}

export function derivedKeyStatus(record: ApiKeyRecord, now = Date.now()): "active" | "revoked" | "expired" {
  if (record.status === "revoked" || !record.active) return "revoked";
  if (record.expires_at && Date.parse(record.expires_at) <= now) return "expired";
  return "active";
}

export function publicUser(row: UserRow): PublicUser {
  const { password_hash: _hash, username_lower: _u, email_lower: _e, ...rest } = row;
  return rest;
}

export function maskKey(prefix: string, id: string): string {
  const tail = id.replace(/-/g, "").slice(-4);
  return `${prefix || "aomi_sk_"}${"•".repeat(12)}${tail}`;
}

export function viewKey(record: ApiKeyRecord, now = Date.now()): KeyView {
  const { key_hash: _hash, ...rest } = record;
  return {
    ...rest,
    derived_status: derivedKeyStatus(record, now),
    masked: maskKey(record.prefix, record.id),
  };
}

/** UTC midnight after the given instant, as ISO string. */
export function nextUtcReset(now = Date.now()): string {
  const date = new Date(now);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)).toISOString();
}

export function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}
