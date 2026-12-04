import crypto from "node:crypto";
import { cookies } from "next/headers";
import { db, dbEnabled } from "@/lib/db";
import { ApiError } from "@/lib/scraper/errors";
import { apiKeys, hashSecret, sessions, users } from "@/lib/accounts/store";
import { currentSession, envAdminEmails, setUserCookie } from "@/lib/accounts/session";
import { publicUser, type PublicUser } from "@/lib/accounts/types";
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
 * Admin access = a signed-in account whose role is admin, or the legacy
 * env-password session when nobody is signed in.
 *
 * A signed-in account always decides: a free/premium account never inherits
 * admin rights from an old env cookie left in the same browser, which is how a
 * normal user could open /admin after the owner had used the same device.
 */
export async function isAdmin(): Promise<boolean> {
  const active = await currentSession().catch(() => null);
  if (active) return active.user.role === "admin" && active.user.status === "active";
  return hasEnvAdminSession();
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

/**
 * The env password (`ADMIN_USERNAME` / `ADMIN_PASSWORD`) is the owner credential,
 * not an account. Signing in with it also signs the owner into a real admin
 * account so the docs, dashboard and admin panel share one session instead of
 * asking the owner to log in a second time.
 *
 * Returns the linked account, or null when the account store is unavailable (the
 * env cookie alone still works in that case).
 */
export async function provisionEnvAdminSession(request?: Request): Promise<PublicUser | null> {
  const username = process.env.ADMIN_USERNAME?.trim() || "admin";
  const email = (envAdminEmails()[0] ?? `${username.toLowerCase()}@aomi.local`).toLowerCase();
  try {
    let user = await users.findByEmail(email);
    if (!user) {
      const base = username.toLowerCase().replace(/[^a-z0-9._-]/g, "") || "admin";
      for (let attempt = 0; attempt < 5 && !user; attempt += 1) {
        try {
          user = await users.create({
            username: attempt === 0 ? base : `${base}${attempt + 1}`,
            email,
            // The env password is the only credential for this account.
            password_hash: crypto.randomBytes(32).toString("hex"),
            role: "admin",
          });
        } catch (error) {
          if ((error as { code?: string }).code !== "CONFLICT") throw error;
        }
      }
    } else if (user.role !== "admin" || user.status !== "active") {
      user = (await users.update(user.id, { role: "admin", status: "active" })) ?? user;
    }
    if (!user) return null;
    const { id } = await sessions.create(user.id, {
      ip_hash: null,
      user_agent: request?.headers.get("user-agent") ?? null,
    });
    await setUserCookie(id);
    return publicUser(user);
  } catch (error) {
    console.error("auth: env admin session provisioning failed", error);
    return null;
  }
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
