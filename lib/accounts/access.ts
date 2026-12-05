import { activeEntitlement } from "@/lib/billing/entitlement";
import { consumePackage } from "@/lib/billing/quota";
import { reconcileAccountBilling } from "@/lib/billing/service";
import { apiKeys, hashSecret, usage, users, whitelist } from "@/lib/accounts/store";
import { clientIp } from "@/lib/accounts/guard";
import {
  DEFAULT_KEY_RATE_LIMIT,
  hasPremiumRole,
  DEFAULT_LIMITED_DAILY_CAP,
  isPremiumUsable,
  nextUtcReset,
  type AccessGrant,
  type ApiKeyRecord,
  type EndpointAccess,
  type EndpointConfig,
  type QuotaSnapshot,
} from "@/lib/accounts/types";
import { endpointRules } from "@/lib/accounts/store";

export class ApiAccessError extends Error {
  status: number;
  code: string;
  details?: Record<string, string>;
  headers?: Record<string, string>;
  constructor(status: number, code: string, message: string, options?: { details?: Record<string, string>; headers?: Record<string, string> }) {
    super(message);
    this.name = "ApiAccessError";
    this.status = status;
    this.code = code;
    this.details = options?.details;
    this.headers = options?.headers;
  }
}

export function extractToken(request: Request): string | null {
  const header = request.headers.get("x-api-key")?.trim();
  if (header) return header.slice(0, 200);
  const authorization = request.headers.get("authorization")?.trim() ?? "";
  if (/^bearer\s+/i.test(authorization)) return authorization.replace(/^bearer\s+/i, "").trim().slice(0, 200) || null;
  const queryKey = new URL(request.url).searchParams.get("apikey");
  return queryKey && queryKey.length <= 200 ? queryKey : null;
}

/** Legacy `API_KEYS=name:key,name:key` entries keep working as owner-level keys. */
function legacyEnvKey(token: string): { name: string } | null {
  const entries = (process.env.API_KEYS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const hash = hashSecret(token);
  for (const entry of entries) {
    const separator = entry.indexOf(":");
    const name = separator > 0 ? entry.slice(0, separator).trim() : "env";
    const value = separator > 0 ? entry.slice(separator + 1).trim() : entry;
    if (value && hashSecret(value) === hash) return { name };
  }
  return null;
}

function quotaFrom(limit: number | null, used: number, now: number): QuotaSnapshot {
  return {
    limit,
    used,
    remaining: limit === null ? null : Math.max(limit - used, 0),
    reset_at: nextUtcReset(now),
  };
}

export function quotaHeaders(quota: QuotaSnapshot | null): Record<string, string> {
  if (!quota) return {};
  const headers: Record<string, string> = {
    "x-quota-used": String(quota.used),
    ...(quota.reset_at ? { "x-quota-reset": quota.reset_at } : {}),
    ...(quota.period ? { "x-quota-period": quota.period } : {}),
  };
  if (quota.limit === null) {
    headers["x-quota-limit"] = "unlimited";
    headers["x-quota-remaining"] = "unlimited";
  } else {
    headers["x-quota-limit"] = String(quota.limit);
    headers["x-quota-remaining"] = String(quota.remaining ?? 0);
  }
  return headers;
}

function premiumRequired(endpointId: string): ApiAccessError {
  return new ApiAccessError(403, "PREMIUM_REQUIRED", "Premium Access Required — endpoint ini hanya bisa dipakai dengan Premium API Key yang aktif.", {
    details: { endpoint: endpointId, required: "premium" },
  });
}

function quotaExceeded(quota: QuotaSnapshot): ApiAccessError {
  return new ApiAccessError(429, "DAILY_QUOTA_EXCEEDED", "Kuota harian habis. Coba lagi setelah reset UTC.", {
    details: {
      limit: String(quota.limit ?? "unlimited"),
      used: String(quota.used),
      remaining: String(quota.remaining ?? 0),
      reset_at: quota.reset_at ?? "never",
    },
    headers: { ...quotaHeaders(quota), "retry-after": String(Math.max(1, Math.ceil((Date.parse(quota.reset_at ?? new Date(Date.now() + 60000).toISOString()) - Date.now()) / 1000))) },
  });
}

function endpointLimitedExceeded(endpointId: string, used: number, limit: number): ApiAccessError {
  return new ApiAccessError(429, "ENDPOINT_LIMIT_EXCEEDED", "Batas harian endpoint ini sudah tercapai.", {
    details: { endpoint: endpointId, limit: String(limit), used: String(used), reset_at: nextUtcReset() },
  });
}

async function keyAccess(token: string, endpoint: EndpointConfig, ip: string, now: number): Promise<AccessGrant> {
  const record = await apiKeys.byHash(hashSecret(token));
  if (!record) {
    const legacy = legacyEnvKey(token);
    if (legacy) {
      return {
        authenticated: true,
        userId: null,
        username: legacy.name,
        keyId: null,
        keyPrefix: legacy.name.slice(0, 14),
        keyType: "premium",
        rateLimit: 600,
        quota: null,
        endpointAccess: endpoint.access,
        endpointId: endpoint.endpoint_id,
        endpointDailyLimit: endpoint.daily_limit,
      };
    }
    throw new ApiAccessError(401, "INVALID_API_KEY", "API key tidak valid. Periksa kembali key-mu.");
  }

  return authorizeRecord(record, endpoint, ip, now);
}

async function authorizeRecord(record: ApiKeyRecord, endpoint: EndpointConfig, ip: string, now: number): Promise<AccessGrant> {
  if (record.status !== "active" || !record.active) {
    throw new ApiAccessError(401, "API_KEY_REVOKED", "API key ini sudah dicabut.");
  }

  const expired = record.expires_at ? Date.parse(record.expires_at) : null;
  if (expired !== null && Number.isFinite(expired) && expired <= now) {
    throw new ApiAccessError(410, "API_KEY_EXPIRED", "API key ini sudah kedaluwarsa. Minta admin memperpanjang atau buat key baru.");
  }

  let user = null;
  if (record.user_id) {
    user = await users.findById(record.user_id);
    if (!user) throw new ApiAccessError(401, "INVALID_API_KEY", "API key tidak valid. Periksa kembali key-mu.");
    if (user.status === "active" && await reconcileAccountBilling(user)) user = await users.findById(record.user_id);
    now = Date.now();
    if (!user || user.status !== "active") {
      throw new ApiAccessError(403, "ACCOUNT_DISABLED", "Akun pemilik key ini sedang dinonaktifkan.");
    }
    if (!(await whitelist.allows(user.id, ip))) {
      throw new ApiAccessError(403, "IP_NOT_ALLOWED", "Alamat IP ini tidak ada di whitelist akun.", {
        details: { hint: "Tambahkan IP ini di dashboard, atau matikan whitelist." },
      });
    }
  }

  // Premium access comes from either a premium key or a premium/admin account role.
  const isPremiumKey = (record.type === "premium" && isPremiumUsable(record, now)) || hasPremiumRole(user?.role);
  if (endpoint.access === "premium" && !isPremiumKey) {
    throw premiumRequired(endpoint.endpoint_id);
  }

  let quota: QuotaSnapshot | null = null;
  if (user) {
    const limit = user.quota_limit;
    if (user.role !== "admin" && activeEntitlement(user.billing, now)) {
      const outcome = await consumePackage(user.billing);
      quota = outcome.quota;
      if (!outcome.allowed) throw new ApiAccessError(429, "PACKAGE_QUOTA_EXCEEDED", "Kuota total paketmu sudah habis. Pilih paket baru untuk melanjutkan.", { headers: quotaHeaders(quota) });
    } else if (limit === null) {
      const snapshot = await usage.peek(user.id, null, now);
      quota = quotaFrom(null, snapshot.used, now);
    } else {
      const outcome = await usage.consume(user.id, limit, now);
      quota = quotaFrom(limit, outcome.used, now);
      if (!outcome.allowed) throw quotaExceeded(quota);
    }
  }

  if (endpoint.access === "limited" && user) {
    const cap = endpoint.daily_limit ?? DEFAULT_LIMITED_DAILY_CAP;
    const outcome = await usage.consumeEndpoint(user.id, endpoint.endpoint_id, cap, now);
    if (!outcome.allowed) throw endpointLimitedExceeded(endpoint.endpoint_id, outcome.used, cap);
  }

  return {
    authenticated: true,
    userId: record.user_id,
    username: user?.username ?? null,
    keyId: record.id,
    keyPrefix: record.prefix,
    keyType: isPremiumKey ? "premium" : record.type,
    rateLimit: record.rate_limit || DEFAULT_KEY_RATE_LIMIT,
    quota,
    endpointAccess: endpoint.access,
    endpointId: endpoint.endpoint_id,
    endpointDailyLimit: endpoint.daily_limit,
  };
}

/**
 * Single authorization path for the public REST API. Every branch that reaches
 * the upstream provider must pass through here first.
 */
export async function authorizeApiRequest(request: Request, endpointId: string): Promise<AccessGrant> {
  const now = Date.now();
  const endpoint = await endpointRules.effective(endpointId);
  if (!endpoint.enabled || endpoint.access === "disabled") {
    throw new ApiAccessError(503, "ENDPOINT_DISABLED", "Endpoint ini sedang dinonaktifkan.");
  }

  const ip = clientIp(request);
  const token = extractToken(request);

  if (token) return keyAccess(token, endpoint, ip, now);

  throw new ApiAccessError(401, "API_KEY_REQUIRED", "API key wajib dikirim lewat header Authorization: Bearer <key>.", {
    details: {
      hint: "Masuk atau daftar di /login, lalu buat API key di /dashboard.",
      login: "/login",
      register: "/register",
    },
    headers: { "www-authenticate": 'Bearer realm="aomi"' },
  });
}

/** Post-response bookkeeping: last-used stamp and endpoint popularity. */
export async function recordGrantUsage(grant: AccessGrant, ip: string): Promise<void> {
  const tasks: Promise<unknown>[] = [usage.bumpEndpoint(grant.endpointId)];
  if (grant.keyId) tasks.push(apiKeys.touch(grant.keyId, ip));
  await Promise.all(tasks.map((task) => task.catch(() => undefined)));
}

export interface EndpointAccessInfo {
  access: EndpointAccess;
  enabled: boolean;
  daily_limit: number | null;
  description: string | null;
  doc_category: string | null;
}

export async function accessMap(): Promise<Record<string, EndpointAccessInfo>> {
  const stored = await endpointRules.all().catch(() => ({}) as Record<string, EndpointConfig>);
  const map: Record<string, EndpointAccessInfo> = {};
  for (const [id, config] of Object.entries(stored)) {
    map[id] = {
      access: config.access,
      enabled: config.enabled,
      daily_limit: config.daily_limit,
      description: config.description ?? null,
      doc_category: config.doc_category ?? null,
    };
  }
  return map;
}
