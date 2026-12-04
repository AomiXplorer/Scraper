import crypto from "node:crypto";
import { cookies } from "next/headers";
import { db, dbEnabled } from "@/lib/db";
import { ApiError } from "@/lib/scraper/errors";
import { apiKeys, hashSecret } from "@/lib/accounts/store";
import { currentSession } from "@/lib/accounts/session";
import { clientIp as resolveClientIp } from "@/lib/accounts/guard";
import { DEFAULT_KEY_RATE_LIMIT, type KeyType } from "@/lib/accounts/types";

export const ADMIN_COOKIE = "scraper_admin";
const SESSION_SECONDS = 12 * 60 * 60;

function sessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET ?? "";
}

export function adminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_SESSION_SECRET);
}

function sign(value: string): string {
  return crypto.createHmac("sha256", sessionSecret()).update(value).digest("hex");
}

export function createSessionValue(): string {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = String(expires);
  return `${payload}.${sign(payload)}`;
}

export function verifySessionValue(value: string | undefined): boolean {
  if (!value || !sessionSecret()) return false;
  const [expires, signature] = value.split(".");
  if (!expires || !signature) return false;
  const expected = sign(expires);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  if (!crypto.timingSafeEqual(a, b)) return false;
  return Number(expires) * 1000 > Date.now();
}

export function checkPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  if (!expected) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function checkAdminCredentials(username: string, password: string): boolean {
  const expectedUsername = (process.env.ADMIN_USERNAME?.trim() || "admin").toLowerCase();
  const supplied = crypto.createHash("sha256").update(username.trim().toLowerCase()).digest();
  const expected = crypto.createHash("sha256").update(expectedUsername).digest();
  const usernameMatches = crypto.timingSafeEqual(supplied, expected);
  const passwordMatches = checkPassword(password);
  return usernameMatches && passwordMatches;
}

/** Env-password session (the original admin login). */
export async function hasEnvAdminSession(): Promise<boolean> {
  const store = await cookies();
  return verifySessionValue(store.get(ADMIN_COOKIE)?.value);
}

/**
 * Admin access = env-password session OR a signed-in user whose role is admin.
 * Both paths end here so every admin route shares one gate.
 */
export async function isAdmin(): Promise<boolean> {
  if (await hasEnvAdminSession()) return true;
  const active = await currentSession();
  return active?.user.role === "admin" && active.user.status === "active";
}

export async function requireAdmin(): Promise<void> {
  if (await isAdmin()) return;
  if (!adminConfigured() && !process.env.ADMIN_SESSION_SECRET) {
    throw new ApiError("FORBIDDEN", "Admin access is not configured on this deployment", {
      hint: "Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET in the environment.",
    });
  }
  throw new ApiError("UNAUTHORIZED", "Admin session required");
}

/** Who performed an admin action, for the audit log. */
export async function adminActor(): Promise<string> {
  if (await hasEnvAdminSession()) return `env:${(process.env.ADMIN_USERNAME || "admin").toLowerCase()}`;
  const active = await currentSession();
  return active ? `user:${active.user.id}` : "unknown";
}

export function hashKey(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function generateApiKey(): { key: string; hash: string; prefix: string } {
  const raw = crypto.randomBytes(24).toString("base64url");
  const key = `sk_scr_${raw}`;
  return { key, hash: hashKey(key), prefix: key.slice(0, 14) };
}

export function hashIp(ip: string): string {
  const salt = process.env.ADMIN_SESSION_SECRET ?? "scraper";
  return crypto.createHash("sha256").update(`${ip}:${salt}`).digest("hex").slice(0, 16);
}

export function clientIp(request: Request): string {
  return resolveClientIp(request);
}

export interface AuthContext {
  authenticated: boolean;
  keyPrefix: string | null;
  keyId: string | null;
  rateLimit: number;
  keyType: KeyType | null;
  userId: string | null;
}

const ANON_LIMIT = Number(process.env.ANON_RATE_LIMIT ?? 40);

/**
 * Optional key authentication for the public scraper routes (`/:source/:version`).
 * Scrapers are open: a request without a key is answered anonymously under the
 * per-IP anonymous rate limit. A key is only used when one is sent, so the same
 * key store can raise the rate limit without ever blocking the playground.
 *
 * The REST API (`/api/v1`) is the gated surface: it always requires a key through
 * the central authorizeApiRequest(), which enforces quota, expiry, whitelist and
 * endpoint access in one place.
 */
export async function authenticate(request: Request): Promise<AuthContext> {
  const header = request.headers.get("x-api-key") ?? "";
  const authorization = request.headers.get("authorization") ?? "";
  const token = header || (authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "");

  if (!token) {
    return { authenticated: false, keyPrefix: null, keyId: null, rateLimit: ANON_LIMIT, keyType: null, userId: null };
  }

  const hash = hashSecret(token);

  if (dbEnabled) {
    try {
      const record = await apiKeys.byHash(hash);
      if (record && record.status === "active") {
        const expires = record.expires_at ? Date.parse(record.expires_at) : null;
        if (expires !== null && Number.isFinite(expires) && expires <= Date.now()) {
          throw new ApiError("UNAUTHORIZED", "This API key has expired", { hint: "Ask the platform owner for a new key." });
        }
        return {
          authenticated: true,
          keyPrefix: record.prefix,
          keyId: record.id,
          rateLimit: record.rate_limit || DEFAULT_KEY_RATE_LIMIT,
          keyType: record.type,
          userId: record.user_id,
        };
      }
      if (record) {
        throw new ApiError("UNAUTHORIZED", "This API key was revoked", { hint: "Ask the platform owner for a new key." });
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      console.error("auth: key lookup failed", error);
    }
  }

  const fallback = (process.env.API_KEYS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => entry.split(":").map((part) => part.trim()));

  for (const [name, value] of fallback) {
    if (value && hashKey(value) === hash) {
      return {
        authenticated: true,
        keyPrefix: (name || "env").slice(0, 14),
        keyId: null,
        rateLimit: 600,
        keyType: "premium",
        userId: null,
      };
    }
  }

  throw new ApiError("UNAUTHORIZED", "This API key is not valid", {
    hint: "Check the key, or ask the platform owner to issue a new one.",
  });
}

export { db };
