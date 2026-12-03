import crypto from "node:crypto";
import { cookies } from "next/headers";
import { db, dbEnabled } from "@/lib/db";
import { ApiError } from "@/lib/scraper/errors";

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

export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  return verifySessionValue(store.get(ADMIN_COOKIE)?.value);
}

export async function requireAdmin(): Promise<void> {
  if (!adminConfigured()) {
    throw new ApiError("FORBIDDEN", "Admin access is not configured on this deployment", {
      hint: "Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET in the environment.",
    });
  }
  if (!(await isAdmin())) {
    throw new ApiError("UNAUTHORIZED", "Admin session required");
  }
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
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "0.0.0.0";
}

export interface AuthContext {
  authenticated: boolean;
  keyPrefix: string | null;
  keyId: string | null;
  rateLimit: number;
}

const ANON_LIMIT = Number(process.env.ANON_RATE_LIMIT ?? 40);

export async function authenticate(request: Request): Promise<AuthContext> {
  const header = request.headers.get("x-api-key") ?? "";
  const authorization = request.headers.get("authorization") ?? "";
  const token = header || (authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "");

  if (!token) {
    if (process.env.REQUIRE_API_KEY === "true") {
      throw new ApiError("UNAUTHORIZED", "An API key is required", {
        hint: "Send it in the x-api-key header. Ask the platform owner for a key.",
      });
    }
    return { authenticated: false, keyPrefix: null, keyId: null, rateLimit: ANON_LIMIT };
  }

  const hash = hashKey(token);

  if (dbEnabled) {
    try {
      const row = await db.keys.byHash(hash);
      if (row) {
        return {
          authenticated: true,
          keyPrefix: row.prefix,
          keyId: row.id,
          rateLimit: row.rate_limit || 240,
        };
      }
    } catch (error) {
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
      return { authenticated: true, keyPrefix: (name || "env").slice(0, 14), keyId: null, rateLimit: 600 };
    }
  }

  throw new ApiError("UNAUTHORIZED", "This API key is not valid", {
    hint: "Check the key, or ask the platform owner to issue a new one.",
  });
}
