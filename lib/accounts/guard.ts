import { isIP } from "node:net";

/**
 * Client address resolution.
 *
 * A proxy header is only trusted when the deployment says so. On Vercel the
 * platform overwrites x-forwarded-for, so the first hop is the real client.
 * Self-hosted deployments must set TRUST_PROXY_HEADER to the header their own
 * proxy overwrites (nginx: x-real-ip, Cloudflare: cf-connecting-ip).
 */
export function clientIp(request: Request): string {
  const configured = (process.env.TRUST_PROXY_HEADER ?? "").trim().toLowerCase();
  const header = configured || (process.env.VERCEL ? "x-forwarded-for" : "");

  if (header === "x-forwarded-for") {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim() ?? "";
      if (isIP(first)) return first;
    }
  }
  if (header && header !== "x-forwarded-for") {
    const value = request.headers.get(header)?.trim() ?? "";
    if (isIP(value)) return value;
  }
  // No trusted proxy configured: do not pretend to know the address.
  return "unknown";
}

export function isKnownIp(ip: string): boolean {
  return isIP(ip) !== 0;
}

export class RequestError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "RequestError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function allowedHosts(): Set<string> {
  const hosts = new Set<string>();
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (site) {
    try {
      hosts.add(new URL(site).host);
    } catch {
      /* ignore a malformed public URL */
    }
  }
  return hosts;
}

/**
 * CSRF defence for cookie-authenticated writes: the browser must say the
 * request came from this origin. Non-browser clients (curl, server-to-server)
 * send neither header and carry no session cookie, so they are unaffected.
 */
export function assertSameOrigin(request: Request): void {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    throw new RequestError(403, "CROSS_ORIGIN_BLOCKED", "Permintaan lintas situs ditolak.");
  }

  const origin = request.headers.get("origin");
  if (!origin) return;
  let originHost = "";
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new RequestError(403, "CROSS_ORIGIN_BLOCKED", "Origin permintaan tidak valid.");
  }
  const requestHost = new URL(request.url).host;
  const hosts = allowedHosts();
  hosts.add(requestHost);
  if (!hosts.has(originHost)) {
    throw new RequestError(403, "CROSS_ORIGIN_BLOCKED", "Permintaan lintas situs ditolak.");
  }
}

const MAX_BODY_BYTES = 32 * 1024;

export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    throw new RequestError(413, "BODY_TOO_LARGE", "Body permintaan terlalu besar.");
  }
  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
    throw new RequestError(413, "BODY_TOO_LARGE", "Body permintaan terlalu besar.");
  }
  if (!raw.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new RequestError(400, "VALIDATION_ERROR", "Body harus berupa JSON yang valid.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new RequestError(400, "VALIDATION_ERROR", "Body harus berupa object JSON.");
  }
  return parsed as Record<string, unknown>;
}

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers },
  });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof RequestError) {
    return jsonResponse({ ok: false, error: error.message, code: error.code, ...(error.details ? { details: error.details } : {}) }, error.status);
  }
  if (error && typeof error === "object" && "status" in error && typeof (error as { status: unknown }).status === "number") {
    const typed = error as { status: number; message?: string; code?: string };
    return jsonResponse({ ok: false, error: typed.message ?? "Permintaan gagal.", code: typed.code }, typed.status);
  }
  console.error("api error", error);
  return jsonResponse({ ok: false, error: "Terjadi kesalahan di server." }, 500);
}

export function requireString(value: unknown, field: string, max = 200): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new RequestError(400, "VALIDATION_ERROR", `${field} wajib diisi.`);
  }
  if (value.length > max) throw new RequestError(400, "VALIDATION_ERROR", `${field} terlalu panjang.`);
  return value.trim();
}
