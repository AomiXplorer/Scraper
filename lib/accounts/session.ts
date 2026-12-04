import crypto from "node:crypto";
import { reconcileAccountBilling } from "@/lib/billing/service";
import { cookies } from "next/headers";
import { sessions, users } from "@/lib/accounts/store";
import type { PublicUser, SessionRecord, UserRow } from "@/lib/accounts/types";
import { publicUser } from "@/lib/accounts/types";

export const USER_COOKIE = "aomi_session";
const COOKIE_MAX_AGE = 7 * 24 * 60 * 60;

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

function sessionSecret(): string {
  return process.env.ADMIN_SESSION_SECRET ?? "";
}

export function userSessionsConfigured(): boolean {
  return Boolean(sessionSecret());
}

function sign(value: string): string {
  return crypto.createHmac("sha256", sessionSecret()).update(`user-session:${value}`).digest("hex");
}

function packCookie(sessionId: string): string {
  return `${sessionId}.${sign(sessionId)}`;
}

function unpackCookie(value: string | undefined): string | null {
  if (!value || value.length > 256 || !sessionSecret()) return null;
  const [id, signature, extra] = value.split(".");
  if (!id || !signature || extra !== undefined) return null;
  const expected = sign(id);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return id;
}

export async function setUserCookie(sessionId: string): Promise<void> {
  if (!sessionSecret()) throw new AuthError("Sesi akun belum dikonfigurasi di deployment ini.", 503);
  const store = await cookies();
  store.set(USER_COOKIE, packCookie(sessionId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
}

export async function clearUserCookie(): Promise<void> {
  const store = await cookies();
  store.delete(USER_COOKIE);
}

export async function currentSession(): Promise<{ record: SessionRecord; user: UserRow } | null> {
  if (!userSessionsConfigured()) return null;
  const store = await cookies();
  const id = unpackCookie(store.get(USER_COOKIE)?.value);
  if (!id) return null;
  const record = await sessions.get(id);
  if (!record) return null;
  let user = await users.findById(record.user_id);
  if (!user || user.status !== "active") return null;
  if (await reconcileAccountBilling(user)) user = await users.findById(record.user_id);
  return user && user.status === "active" ? { record, user } : null;
}

export async function currentUser(): Promise<PublicUser | null> {
  const active = await currentSession();
  return active ? publicUser(active.user) : null;
}

export async function requireUser(): Promise<UserRow> {
  const active = await currentSession();
  if (!active) throw new AuthError("Kamu harus masuk terlebih dahulu.", 401);
  return active.user;
}

export async function requireRole(role: "admin"): Promise<UserRow> {
  const user = await requireUser();
  if (user.role !== role) throw new AuthError("Akses admin diperlukan.", 403);
  return user;
}

/** Emails listed in ADMIN_EMAILS are promoted on register and on login. */
export function envAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

export function isEnvAdminEmail(email: string): boolean {
  return envAdminEmails().includes(email.trim().toLowerCase());
}
