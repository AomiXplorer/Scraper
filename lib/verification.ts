import "server-only";
import crypto from "node:crypto";

export const DOCS_COOKIE = "aomi_docs_verified";
export const DOCS_SESSION_SECONDS = 6 * 60 * 60;
export type VerificationAction = "admin_login" | "docs_access";

export class VerificationError extends Error {
  constructor(message: string, public status = 403) { super(message); }
}

export function verificationConfigured(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && process.env.TURNSTILE_HOSTNAMES?.trim());
}

export async function verifyTurnstile(token: unknown, action: VerificationAction, remoteIp?: string): Promise<void> {
  if (!verificationConfigured()) throw new VerificationError("Verifikasi belum siap. Hubungi pengelola.", 503);
  if (typeof token !== "string" || !token.trim() || token.length > 2048) throw new VerificationError("Selesaikan verifikasi bahwa kamu manusia terlebih dahulu.");
  const hosts = new Set((process.env.TURNSTILE_HOSTNAMES || "").split(",").map(host => host.trim().toLowerCase()).filter(Boolean));
  // Development hostnames must never be accepted by the production backend.
  if (process.env.VERCEL_ENV === "production") { hosts.delete("localhost"); hosts.delete("127.0.0.1"); }
  let result: { success?: boolean; action?: string; hostname?: string };
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET!, response: token, ...(remoteIp && remoteIp !== "unknown" ? { remoteip: remoteIp } : {}) }),
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("siteverify unavailable");
    result = await response.json();
  } catch { throw new VerificationError("Layanan verifikasi belum terhubung. Coba lagi sebentar.", 503); }
  if (result?.success !== true || result.action !== action || typeof result.hostname !== "string" || !hosts.has(result.hostname.toLowerCase())) {
    throw new VerificationError("Verifikasi tidak valid atau kedaluwarsa. Silakan verifikasi lagi.");
  }
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", process.env.TURNSTILE_SECRET || "").update(`docs-access:${payload}`).digest("hex");
}
export function createDocsSession(now = Date.now()): string {
  if (!process.env.TURNSTILE_SECRET) throw new VerificationError("Verifikasi belum siap.", 503);
  const expires = String(Math.floor(now / 1000) + DOCS_SESSION_SECONDS);
  return `${expires}.${sign(expires)}`;
}
export function validDocsSession(value: string | undefined, now = Date.now()): boolean {
  if (!value || !process.env.TURNSTILE_SECRET || value.length > 128) return false;
  const [expires, signature, extra] = value.split(".");
  if (extra !== undefined || !/^\d+$/.test(expires || "") || !/^[a-f0-9]{64}$/.test(signature || "")) return false;
  const seconds = Number(expires), current = Math.floor(now / 1000);
  if (!Number.isSafeInteger(seconds) || seconds <= current || seconds > current + DOCS_SESSION_SECONDS) return false;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(sign(expires)));
}
