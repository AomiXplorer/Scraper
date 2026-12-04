import { RequestError } from "@/lib/accounts/guard";

/**
 * Admin expiry presets: 1/7/30/90/180/365 days, a custom date, or lifetime.
 * Returns an ISO date, or null for lifetime.
 */
export function resolveExpiry(value: unknown, custom?: unknown): string | null {
  if (value === "lifetime" || value === null || value === undefined || value === "") return null;
  if (value === "custom") {
    if (typeof custom !== "string" || !custom.trim()) {
      throw new RequestError(400, "VALIDATION_ERROR", "Tanggal kedaluwarsa wajib diisi.");
    }
    const date = new Date(custom);
    if (!Number.isFinite(date.getTime())) throw new RequestError(400, "VALIDATION_ERROR", "Tanggal kedaluwarsa tidak valid.");
    if (date.getTime() <= Date.now()) throw new RequestError(400, "VALIDATION_ERROR", "Tanggal kedaluwarsa harus di masa depan.");
    return date.toISOString();
  }
  const days = Number(value);
  if (!Number.isFinite(days) || days <= 0 || days > 3650) {
    throw new RequestError(400, "VALIDATION_ERROR", "Masa berlaku tidak valid.");
  }
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

export function isPresetDays(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}
