"use client";

/**
 * The API key secret is shown exactly once, by the server. When it is created or
 * regenerated in this browser we keep it in sessionStorage so the playground can
 * reuse it for the rest of the session, and nowhere else.
 */
export interface VaultKey {
  id: string;
  name: string;
  type: "free" | "premium";
  secret: string;
  saved_at: string;
}

const STORAGE = "aomi.api.key.vault.v1";

export function readVault(): VaultKey[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VaultKey[];
    return Array.isArray(parsed) ? parsed.filter((entry) => entry && typeof entry.secret === "string" && typeof entry.id === "string") : [];
  } catch {
    return [];
  }
}

function writeVault(entries: VaultKey[]): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(STORAGE, JSON.stringify(entries.slice(-20)));
  } catch {
    /* private mode: the playground still works with a pasted key */
  }
}

export function saveVaultKey(entry: Omit<VaultKey, "saved_at">): void {
  const entries = readVault().filter((item) => item.id !== entry.id);
  entries.push({ ...entry, saved_at: new Date().toISOString() });
  writeVault(entries);
}

export function removeVaultKey(id: string): void {
  writeVault(readVault().filter((item) => item.id !== id));
}

export function vaultKeyFor(id: string): VaultKey | null {
  return readVault().find((item) => item.id === id) ?? null;
}
