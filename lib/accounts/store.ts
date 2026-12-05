import crypto from "node:crypto";
import { activeEntitlement } from "@/lib/billing/entitlement";
import { KEY_PREFIX, customKeyBody, randomKeyBody } from "@/lib/accounts/key-format";
import { RequestError } from "@/lib/accounts/guard";
import { peekPackage } from "@/lib/billing/quota";
import { redis, redisEnabled, redisPipeline } from "@/lib/redis";
import {
  DEFAULT_DAILY_QUOTA,
  DEFAULT_KEY_RATE_LIMIT,
  DEFAULT_LIMITED_DAILY_CAP,
  type ApiKeyRecord,
  type EndpointAccess,
  type EndpointConfig,
  type KeyStatus,
  type KeyType,
  type QuotaSnapshot,
  type SessionRecord,
  type UserRole,
  type UserRow,
  type UserStatus,
  nextUtcReset,
  normalizeRole,
  utcDay,
} from "@/lib/accounts/types";

/* ------------------------------------------------------------------ keys */

const USER_SET = "scr:users";
const KEY_SET = "scr:keys";
const SESSION_SET = "scr:sessions";
const ENDPOINT_CONFIG_HASH = "scr:endpoint:configs";
const AUDIT_LOG = "scr:logs:audit";
const AUDIT_LOG_SIZE = 500;

export const storeEnabled = redisEnabled;

export class StoreError extends Error {
  constructor(message: string, public code: "CONFLICT" | "NOT_FOUND" | "UNAVAILABLE" | "INVALID" = "INVALID") {
    super(message);
    this.name = "StoreError";
  }
}

function assertStore(): void {
  if (!redisEnabled) throw new StoreError("Database belum terhubung. Hubungi pengelola.", "UNAVAILABLE");
}

function userKey(id: string): string {
  return `scr:user:${id}`;
}
function userEmailKey(email: string): string {
  return `scr:user:email:${email}`;
}
function userNameKey(username: string): string {
  return `scr:user:name:${username}`;
}
function sessionKey(id: string): string {
  return `scr:session:${id}`;
}
function keyKey(id: string): string {
  return `scr:key:${id}`;
}
function keyHashKey(hash: string): string {
  return `scr:key:hash:${hash}`;
}
function userKeysSet(userId: string): string {
  return `scr:keys:user:${userId}`;
}
function usageKey(userId: string, day: string): string {
  return `scr:usage:${userId}:${day}`;
}
function endpointUsageKey(userId: string, endpointId: string, day: string): string {
  return `scr:usage:ep:${userId}:${endpointId}:${day}`;
}
function whitelistKey(userId: string): string {
  return `scr:whitelist:${userId}`;
}
function whitelistToggleKey(userId: string): string {
  return `scr:whitelist:on:${userId}`;
}
function endpointStatsKey(day: string): string {
  return `scr:stats:endpoints:${day}`;
}

function parse<T>(value: unknown): T | null {
  if (typeof value !== "string" || !value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function secondsUntilUtcReset(now = Date.now()): number {
  return Math.max(60, Math.ceil((Date.parse(nextUtcReset(now)) - now) / 1000) + 3600);
}

/* --------------------------------------------------------------- hashing */

export function hashSecret(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function hashIpAddress(ip: string): string {
  const salt = process.env.ADMIN_SESSION_SECRET ?? process.env.TURNSTILE_SECRET ?? "aomi";
  return crypto.createHash("sha256").update(`${ip}:${salt}`).digest("hex").slice(0, 16);
}

/** aomix_ + 16 random base36 characters: short, but still ~82 bits of entropy. */
export function generateKeySecret(): { secret: string; hash: string; prefix: string } {
  const secret = `${KEY_PREFIX}${randomKeyBody()}`;
  return { secret, hash: hashSecret(secret), prefix: secret.slice(0, 12) };
}

/** A generated secret whose hash is not in use yet. Collisions are ~2^-82, so one attempt is the norm. */
async function unusedGeneratedKey(): Promise<{ secret: string; hash: string; prefix: string }> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const generated = generateKeySecret();
    if (Number(await redis("EXISTS", keyHashKey(generated.hash))) === 0) return generated;
  }
  throw new RequestError(503, "KEY_GENERATION_FAILED", "Gagal membuat API key yang unik. Coba lagi.");
}

/** Custom bodies are chosen by the account, so the format and the hash are checked before writing. */
async function customKeySecret(raw: string): Promise<{ secret: string; hash: string; prefix: string }> {
  const checked = customKeyBody(raw);
  if (!checked.ok) throw new RequestError(400, "KEY_FORMAT", checked.message);
  const secret = checked.body;
  const hash = hashSecret(secret);
  if (Number(await redis("EXISTS", keyHashKey(hash))) !== 0) {
    throw new RequestError(409, "KEY_TAKEN", "Key itu sudah dipakai akun lain. Pilih yang berbeda.");
  }
  return { secret, hash, prefix: secret.length > 4 ? secret.slice(0, Math.min(6, secret.length - 4)) : "" };
}

export function newId(): string {
  return crypto.randomUUID();
}

/* ----------------------------------------------------------------- users */

function normalizeUser(raw: unknown): UserRow | null {
  const row = parse<UserRow & { quota_limit?: number | null }>(raw);
  if (!row || typeof row.id !== "string") return null;
  return {
    ...row,
    role: row.role === "premium" && row.billing?.managed_role && !activeEntitlement(row.billing) ? "free" : normalizeRole(row.role),
    status: (row.status === "disabled" ? "disabled" : "active") as UserStatus,
    quota_limit:
      row.quota_limit === null || (row.quota_limit as unknown) === "unlimited"
        ? null
        : Number.isFinite(Number(row.quota_limit))
          ? Number(row.quota_limit)
          : DEFAULT_DAILY_QUOTA,
  };
}

export interface CreateUserInput {
  username: string;
  email: string;
  password_hash: string;
  role?: UserRole;
  quota_limit?: number | null;
}

export const users = {
  async findById(id: string): Promise<UserRow | null> {
    if (!redisEnabled) return null;
    return normalizeUser(await redis("GET", userKey(id)));
  },

  async findByEmail(email: string): Promise<UserRow | null> {
    if (!redisEnabled) return null;
    const id = await redis<string | null>("GET", userEmailKey(email.trim().toLowerCase()));
    return id ? users.findById(id) : null;
  },

  async findByUsername(username: string): Promise<UserRow | null> {
    if (!redisEnabled) return null;
    const id = await redis<string | null>("GET", userNameKey(username.trim().toLowerCase()));
    return id ? users.findById(id) : null;
  },

  async list(): Promise<UserRow[]> {
    if (!redisEnabled) return [];
    const ids = (await redis<string[]>("SMEMBERS", USER_SET)) ?? [];
    if (ids.length === 0) return [];
    const rows = await redisPipeline(ids.map((id) => ["GET", userKey(id)]));
    return rows
      .map(normalizeUser)
      .filter((row): row is UserRow => Boolean(row))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async create(input: CreateUserInput): Promise<UserRow> {
    assertStore();
    const username = input.username.trim();
    const email = input.email.trim();
    const usernameLower = username.toLowerCase();
    const emailLower = email.toLowerCase();
    const id = newId();
    const now = new Date().toISOString();

    const emailClaim = await redis<string | null>("SET", userEmailKey(emailLower), id, "NX");
    if (emailClaim === null) throw new StoreError("Email sudah terdaftar.", "CONFLICT");
    const nameClaim = await redis<string | null>("SET", userNameKey(usernameLower), id, "NX");
    if (nameClaim === null) {
      await redis("DEL", userEmailKey(emailLower));
      throw new StoreError("Username sudah dipakai.", "CONFLICT");
    }

    const row: UserRow = {
      id,
      username,
      username_lower: usernameLower,
      email,
      email_lower: emailLower,
      password_hash: input.password_hash,
      role: input.role ?? "free",
      status: "active",
      quota_limit: input.quota_limit === undefined ? DEFAULT_DAILY_QUOTA : input.quota_limit,
      created_at: now,
      updated_at: now,
      last_login_at: null,
    };
    try {
      await redisPipeline([
        ["SET", userKey(id), JSON.stringify(row)],
        ["SADD", USER_SET, id],
      ]);
    } catch (error) {
      await redisPipeline([
        ["DEL", userEmailKey(emailLower)],
        ["DEL", userNameKey(usernameLower)],
      ]).catch(() => undefined);
      throw error;
    }
    return row;
  },

  async update(id: string, patch: Partial<Pick<UserRow, "username" | "email" | "role" | "status" | "quota_limit" | "last_login_at" | "password_hash">>): Promise<UserRow | null> {
    assertStore();
    const existing = await users.findById(id);
    if (!existing) return null;

    const next: UserRow = { ...existing, updated_at: new Date().toISOString() };
    const commands: (string | number)[][] = [];

    if (patch.username && patch.username.trim().toLowerCase() !== existing.username_lower) {
      const username = patch.username.trim();
      const lower = username.toLowerCase();
      const claim = await redis<string | null>("SET", userNameKey(lower), id, "NX");
      if (claim === null) throw new StoreError("Username sudah dipakai.", "CONFLICT");
      commands.push(["DEL", userNameKey(existing.username_lower)]);
      next.username = username;
      next.username_lower = lower;
    }

    if (patch.email && patch.email.trim().toLowerCase() !== existing.email_lower) {
      const email = patch.email.trim();
      const lower = email.toLowerCase();
      const claim = await redis<string | null>("SET", userEmailKey(lower), id, "NX");
      if (claim === null) throw new StoreError("Email sudah terdaftar.", "CONFLICT");
      commands.push(["DEL", userEmailKey(existing.email_lower)]);
      next.email = email;
      next.email_lower = lower;
    }

    if (patch.role !== undefined) next.role = patch.role;
    if (patch.status !== undefined) next.status = patch.status;
    if (patch.quota_limit !== undefined) next.quota_limit = patch.quota_limit;
    if (patch.last_login_at !== undefined) next.last_login_at = patch.last_login_at;
    if (patch.password_hash !== undefined) next.password_hash = patch.password_hash;

    // Merge only this edit into the latest row: login/admin edits must never
    // overwrite an entitlement atomically granted by a simultaneous payment.
    const fields: Record<string, unknown> = { updated_at: next.updated_at };
    for (const field of Object.keys(patch) as (keyof typeof patch)[]) {
      if (patch[field] === undefined) continue;
      // JSON null does not survive a Redis cjson merge, so unlimited is stored as a
      // sentinel string and normalised back to null when the row is read.
      fields[field] = field === "quota_limit" && patch[field] === null ? "unlimited" : next[field];
    }
    if (patch.username) fields.username_lower = next.username_lower;
    if (patch.email) fields.email_lower = next.email_lower;
    commands.push(["EVAL", `
local raw=redis.call('GET',KEYS[1]); if not raw then return 0 end
local u=cjson.decode(raw); local p=cjson.decode(ARGV[1]); for k,v in pairs(p) do u[k]=v end
if p.role and u.billing then u.billing.managed_role=false end
redis.call('SET',KEYS[1],cjson.encode(u)); return 1
`, 1, userKey(id), JSON.stringify(fields)]);
    await redisPipeline(commands);
    return users.findById(id);
  },

  async remove(id: string): Promise<boolean> {
    assertStore();
    const existing = await users.findById(id);
    if (!existing) return false;
    const keyIds = (await redis<string[]>("SMEMBERS", userKeysSet(id))) ?? [];
    const commands: (string | number)[][] = [
      ["DEL", userKey(id)],
      ["DEL", userEmailKey(existing.email_lower)],
      ["DEL", userNameKey(existing.username_lower)],
      ["DEL", whitelistKey(id)],
      ["DEL", whitelistToggleKey(id)],
      ["DEL", userKeysSet(id)],
      ["SREM", USER_SET, id],
    ];
    for (const keyId of keyIds) {
      const record = parse<ApiKeyRecord>(await redis("GET", keyKey(keyId)));
      commands.push(["DEL", keyKey(keyId)]);
      commands.push(["SREM", KEY_SET, keyId]);
      if (record?.key_hash) commands.push(["DEL", keyHashKey(record.key_hash)]);
    }
    await redisPipeline(commands);
    return true;
  },

  /** Session revocation helper: bump this to invalidate every cookie for a user. */
  async sessions(userId: string): Promise<string[]> {
    if (!redisEnabled) return [];
    const ids = (await redis<string[]>("SMEMBERS", `scr:sessions:user:${userId}`)) ?? [];
    return ids;
  },
};

/* -------------------------------------------------------------- sessions */

const SESSION_SECONDS = 7 * 24 * 60 * 60;

export const sessions = {
  async create(userId: string, meta: { ip_hash?: string | null; user_agent?: string | null }): Promise<{ id: string; record: SessionRecord }> {
    assertStore();
    const id = crypto.randomBytes(32).toString("base64url");
    const now = Date.now();
    const record: SessionRecord = {
      id,
      user_id: userId,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + SESSION_SECONDS * 1000).toISOString(),
      ip_hash: meta.ip_hash ?? null,
      user_agent: meta.user_agent ? meta.user_agent.slice(0, 200) : null,
    };
    await redisPipeline([
      ["SET", sessionKey(id), JSON.stringify(record), "EX", SESSION_SECONDS],
      ["SADD", `scr:sessions:user:${userId}`, id],
    ]);
    return { id, record };
  },

  async get(id: string): Promise<SessionRecord | null> {
    if (!redisEnabled) return null;
    const record = parse<SessionRecord>(await redis("GET", sessionKey(id)));
    if (!record) return null;
    if (Date.parse(record.expires_at) <= Date.now()) {
      await redis("DEL", sessionKey(id));
      return null;
    }
    return record;
  },

  async destroy(id: string): Promise<void> {
    if (!redisEnabled) return;
    const record = parse<SessionRecord>(await redis("GET", sessionKey(id)));
    const commands: (string | number)[][] = [["DEL", sessionKey(id)]];
    if (record) commands.push(["SREM", `scr:sessions:user:${record.user_id}`, id]);
    await redisPipeline(commands);
  },

  async destroyAllForUser(userId: string): Promise<void> {
    if (!redisEnabled) return;
    const ids = (await redis<string[]>("SMEMBERS", `scr:sessions:user:${userId}`)) ?? [];
    const commands: (string | number)[][] = [["DEL", `scr:sessions:user:${userId}`]];
    for (const id of ids) commands.push(["DEL", sessionKey(id)]);
    await redisPipeline(commands);
  },

  async listForUser(userId: string): Promise<SessionRecord[]> {
    if (!redisEnabled) return [];
    const ids = (await redis<string[]>("SMEMBERS", `scr:sessions:user:${userId}`)) ?? [];
    const values = await redisPipeline(ids.map((id) => ["GET", sessionKey(id)]));
    return values.map((value) => parse<SessionRecord>(value)).filter((row): row is SessionRecord => Boolean(row));
  },
};

/* ------------------------------------------------------------------ keys */

/** Rows written by the previous key system have no type; they are owner-issued, so keep full access. */
function normalizeKey(raw: unknown): ApiKeyRecord | null {
  const row = parse<ApiKeyRecord>(raw);
  if (!row || typeof row.id !== "string" || typeof row.key_hash !== "string") return null;
  const type: KeyType = row.type === "premium" ? "premium" : row.type === "free" ? "free" : "premium";
  const status: KeyStatus = row.status === "revoked" || row.active === false ? "revoked" : "active";
  return {
    ...row,
    user_id: row.user_id ?? null,
    type,
    status,
    active: status === "active",
    expires_at: row.expires_at ?? null,
    rate_limit: Number(row.rate_limit) > 0 ? Number(row.rate_limit) : DEFAULT_KEY_RATE_LIMIT,
    last_used_at: row.last_used_at ?? null,
  };
}

export interface CreateKeyInput {
  userId: string | null;
  name?: string;
  type: KeyType;
  expires_at?: string | null;
  rate_limit?: number;
  created_by?: string | null;
  /** Premium/admin accounts pick the body themselves; everyone else gets a generated one. */
  customKey?: string | null;
}

export const apiKeys = {
  async byHash(hash: string): Promise<ApiKeyRecord | null> {
    if (!redisEnabled) return null;
    const id = await redis<string | null>("GET", keyHashKey(hash));
    if (!id) return null;
    return apiKeys.byId(id);
  },

  async byId(id: string): Promise<ApiKeyRecord | null> {
    if (!redisEnabled) return null;
    return normalizeKey(await redis("GET", keyKey(id)));
  },

  async listAll(): Promise<ApiKeyRecord[]> {
    if (!redisEnabled) return [];
    const ids = (await redis<string[]>("SMEMBERS", KEY_SET)) ?? [];
    if (ids.length === 0) return [];
    const values = await redisPipeline(ids.map((id) => ["GET", keyKey(id)]));
    return values
      .map(normalizeKey)
      .filter((row): row is ApiKeyRecord => Boolean(row))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async listForUser(userId: string): Promise<ApiKeyRecord[]> {
    if (!redisEnabled) return [];
    const ids = (await redis<string[]>("SMEMBERS", userKeysSet(userId))) ?? [];
    if (ids.length === 0) return [];
    const values = await redisPipeline(ids.map((id) => ["GET", keyKey(id)]));
    return values
      .map(normalizeKey)
      .filter((row): row is ApiKeyRecord => Boolean(row))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async create(input: CreateKeyInput): Promise<{ record: ApiKeyRecord; secret: string }> {
    assertStore();
    const generated = input.customKey ? await customKeySecret(input.customKey) : await unusedGeneratedKey();
    const now = new Date().toISOString();
    const record: ApiKeyRecord = {
      id: newId(),
      user_id: input.userId,
      name: input.name?.trim().slice(0, 60) || "API key",
      key_hash: generated.hash,
      prefix: generated.prefix,
      type: input.type,
      status: "active",
      expires_at: input.expires_at ?? null,
      rate_limit: Math.min(Math.max(Number(input.rate_limit) || DEFAULT_KEY_RATE_LIMIT, 10), 6000),
      active: true,
      created_at: now,
      updated_at: now,
      last_used_at: null,
      created_by: input.created_by ?? null,
    };
    // Claim the hash and write its owner/record atomically. Two identical custom
    // requests must never overwrite one another's key-to-account mapping.
    const created = await redis("EVAL", `
if redis.call('EXISTS', KEYS[2]) == 1 then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SET', KEYS[2], ARGV[1])
redis.call('SADD', KEYS[3], ARGV[1])
if ARGV[3] == '1' then redis.call('SADD', KEYS[4], ARGV[1]) end
return 1
`, 4, keyKey(record.id), keyHashKey(record.key_hash), KEY_SET, userKeysSet(record.user_id || "owner"), record.id, JSON.stringify(record), record.user_id ? "1" : "0");
    if (Number(created) !== 1) throw new RequestError(409, "KEY_TAKEN", "API key ini sudah dipakai. Pilih key yang berbeda.");
    return { record, secret: generated.secret };
  },

  async update(id: string, patch: Partial<Pick<ApiKeyRecord, "name" | "type" | "status" | "expires_at" | "rate_limit">>): Promise<ApiKeyRecord | null> {
    assertStore();
    const existing = await apiKeys.byId(id);
    if (!existing) return null;
    const next: ApiKeyRecord = {
      ...existing,
      ...patch,
      active: (patch.status ?? existing.status) === "active",
      updated_at: new Date().toISOString(),
    };
    await redis("SET", keyKey(id), JSON.stringify(next));
    return next;
  },

  /** Rotate the secret but keep id, owner, type, expiry and history. */
  async regenerate(id: string, customKey?: string): Promise<{ record: ApiKeyRecord; secret: string } | null> {
    assertStore();
    const existing = await apiKeys.byId(id);
    if (!existing) return null;
    if (existing.status === "revoked") throw new RequestError(400, "KEY_REVOKED", "Key sudah dicabut.");
    const generated = customKey ? await customKeySecret(customKey) : await unusedGeneratedKey();
    const next: ApiKeyRecord = {
      ...existing,
      key_hash: generated.hash,
      prefix: generated.prefix,
      status: "active",
      active: true,
      updated_at: new Date().toISOString(),
    };
    const rotated = Number(await redis("EVAL", `
local raw = redis.call('GET', KEYS[1])
if not raw then return -1 end
local current = cjson.decode(raw)
if current.key_hash ~= ARGV[3] or current.status == 'revoked' then return -1 end
if redis.call('EXISTS', KEYS[3]) == 1 then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('DEL', KEYS[2])
redis.call('SET', KEYS[3], ARGV[1])
return 1
`, 3, keyKey(id), keyHashKey(existing.key_hash), keyHashKey(generated.hash), id, JSON.stringify(next), existing.key_hash));
    if (rotated === 0) throw new RequestError(409, "KEY_TAKEN", "API key ini sudah dipakai. Pilih key yang berbeda.");
    if (rotated !== 1) throw new RequestError(409, "KEY_CHANGED", "Key baru saja berubah. Muat ulang lalu coba lagi.");
    return { record: next, secret: generated.secret };
  },

  async revoke(id: string): Promise<ApiKeyRecord | null> {
    assertStore();
    const existing = await apiKeys.byId(id);
    if (!existing) return null;
    const next: ApiKeyRecord = { ...existing, status: "revoked", active: false, updated_at: new Date().toISOString() };
    await redisPipeline([
      ["SET", keyKey(id), JSON.stringify(next)],
      ["DEL", keyHashKey(existing.key_hash)],
    ]);
    return next;
  },

  async remove(id: string): Promise<boolean> {
    assertStore();
    const existing = await apiKeys.byId(id);
    if (!existing) return false;
    const commands: (string | number)[][] = [
      ["DEL", keyKey(id)],
      ["DEL", keyHashKey(existing.key_hash)],
      ["SREM", KEY_SET, id],
    ];
    if (existing.user_id) commands.push(["SREM", userKeysSet(existing.user_id), id]);
    await redisPipeline(commands);
    return true;
  },

  async touch(id: string, ip: string | null): Promise<void> {
    if (!redisEnabled) return;
    const existing = await apiKeys.byId(id);
    if (!existing) return;
    const last = existing.last_used_at ? Date.parse(existing.last_used_at) : 0;
    if (Date.now() - last < 60_000) return;
    await redis("SET", keyKey(id), JSON.stringify({ ...existing, last_used_at: new Date().toISOString(), last_used_ip: ip }));
  },
};

/* ----------------------------------------------------------------- quota */

const QUOTA_SCRIPT = `
local used = tonumber(redis.call('GET', KEYS[1]) or '0')
local limit = tonumber(ARGV[1])
if limit > 0 and used >= limit then
  return {0, used}
end
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIREAT', KEYS[1], ARGV[2])
end
return {1, count}
`;

async function evalCounter(key: string, limit: number, now = Date.now()): Promise<{ allowed: boolean; used: number }> {
  const expireAt = Math.floor(Date.parse(nextUtcReset(now)) / 1000) + 7200;
  const payload = (await redis<[number, number]>("EVAL", QUOTA_SCRIPT, 1, key, String(limit), String(expireAt))) ?? [0, 0];
  const [allowed, used] = Array.isArray(payload) ? payload : [0, 0];
  return { allowed: Number(allowed) === 1, used: Number(used) || 0 };
}

export const usage = {
  /** Atomic daily counter. limit = 0 means unlimited. */
  async consume(userId: string, limit: number, now = Date.now()): Promise<{ allowed: boolean; used: number }> {
    assertStore();
    return evalCounter(usageKey(userId, utcDay(now)), limit, now);
  },

  async peek(userId: string, limit: number | null, now = Date.now()): Promise<QuotaSnapshot> {
    const user = redisEnabled ? await users.findById(userId) : null;
    if (user?.role !== "admin" && activeEntitlement(user?.billing, now)) return peekPackage(user.billing);
    const used = redisEnabled ? Number((await redis<string | null>("GET", usageKey(userId, utcDay(now)))) ?? 0) || 0 : 0;
    return {
      limit,
      used,
      remaining: limit === null ? null : Math.max(limit - used, 0),
      reset_at: nextUtcReset(now),
    };
  },

  async consumeEndpoint(userId: string, endpointId: string, limit: number, now = Date.now()): Promise<{ allowed: boolean; used: number }> {
    assertStore();
    return evalCounter(endpointUsageKey(userId, endpointId, utcDay(now)), limit, now);
  },

  async peekEndpoint(userId: string, endpointId: string, limit: number, now = Date.now()): Promise<{ used: number; limit: number }> {
    const used = redisEnabled
      ? Number((await redis<string | null>("GET", endpointUsageKey(userId, endpointId, utcDay(now)))) ?? 0) || 0
      : 0;
    return { used, limit };
  },

  async bumpEndpoint(endpointId: string, now = Date.now()): Promise<void> {
    if (!redisEnabled) return;
    const key = endpointStatsKey(utcDay(now));
    await redisPipeline([
      ["HINCRBY", key, endpointId, 1],
      ["EXPIRE", key, 60 * 60 * 24 * 35],
    ]);
  },

  async topEndpoints(limit = 10, now = Date.now()): Promise<{ endpoint: string; count: number }[]> {
    if (!redisEnabled) return [];
    const flat = (await redis<string[]>("HGETALL", endpointStatsKey(utcDay(now)))) ?? [];
    const rows: { endpoint: string; count: number }[] = [];
    for (let index = 0; index < flat.length; index += 2) {
      rows.push({ endpoint: flat[index], count: Number(flat[index + 1]) || 0 });
    }
    return rows.sort((a, b) => b.count - a.count).slice(0, limit);
  },

  async totalToday(now = Date.now()): Promise<number> {
    if (!redisEnabled) return 0;
    const values = (await redis<string[]>("HGETALL", endpointStatsKey(utcDay(now)))) ?? [];
    let total = 0;
    for (let index = 1; index < values.length; index += 2) total += Number(values[index]) || 0;
    return total;
  },
};

/* ------------------------------------------------------------- whitelist */

export const whitelist = {
  async list(userId: string): Promise<string[]> {
    if (!redisEnabled) return [];
    return ((await redis<string[]>("SMEMBERS", whitelistKey(userId))) ?? []).sort();
  },

  async enabled(userId: string): Promise<boolean> {
    if (!redisEnabled) return false;
    return (await redis<string | null>("GET", whitelistToggleKey(userId))) === "1";
  },

  async setEnabled(userId: string, enabled: boolean): Promise<void> {
    assertStore();
    if (enabled) await redis("SET", whitelistToggleKey(userId), "1");
    else await redis("DEL", whitelistToggleKey(userId));
  },

  async add(userId: string, ip: string): Promise<void> {
    assertStore();
    await redis("SADD", whitelistKey(userId), ip);
  },

  async remove(userId: string, ip: string): Promise<void> {
    assertStore();
    await redis("SREM", whitelistKey(userId), ip);
  },

  async allows(userId: string, ip: string): Promise<boolean> {
    if (!redisEnabled) return false;
    if (!(await whitelist.enabled(userId))) return true;
    const entries = (await redis<string[]>("SMEMBERS", whitelistKey(userId))) ?? [];
    if (entries.length === 0) return false;
    return entries.includes(ip);
  },
};

/* -------------------------------------------------------- endpoint rules */

export const endpointRules = {
  async all(): Promise<Record<string, EndpointConfig>> {
    if (!redisEnabled) return {};
    const flat = (await redis<string[]>("HGETALL", ENDPOINT_CONFIG_HASH)) ?? [];
    const map: Record<string, EndpointConfig> = {};
    for (let index = 0; index < flat.length; index += 2) {
      const config = parse<EndpointConfig>(flat[index + 1]);
      if (config && typeof config.endpoint_id === "string") map[config.endpoint_id] = config;
    }
    return map;
  },

  async get(endpointId: string): Promise<EndpointConfig | null> {
    if (!redisEnabled) return null;
    return parse<EndpointConfig>(await redis("HGET", ENDPOINT_CONFIG_HASH, endpointId));
  },

  async set(config: EndpointConfig): Promise<EndpointConfig> {
    assertStore();
    await redis("HSET", ENDPOINT_CONFIG_HASH, config.endpoint_id, JSON.stringify(config));
    return config;
  },

  async effective(endpointId: string): Promise<EndpointConfig> {
    const stored = await endpointRules.get(endpointId);
    if (stored) return stored;
    return {
      endpoint_id: endpointId,
      access: "free",
      enabled: true,
      daily_limit: DEFAULT_LIMITED_DAILY_CAP,
      updated_at: new Date(0).toISOString(),
      updated_by: null,
    };
  },

  async setAccess(endpointId: string, patch: { access?: EndpointAccess; enabled?: boolean; daily_limit?: number | null; description?: string | null; doc_category?: string | null }, actor: string | null): Promise<EndpointConfig> {
    const current = await endpointRules.effective(endpointId);
    const next: EndpointConfig = {
      ...current,
      ...(patch.access !== undefined ? { access: patch.access } : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      ...(patch.daily_limit !== undefined ? { daily_limit: patch.daily_limit } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      ...(patch.doc_category !== undefined ? { doc_category: patch.doc_category } : {}),
      updated_at: new Date().toISOString(),
      updated_by: actor,
    };
    return endpointRules.set(next);
  },
};

/* --------------------------------------------------------------- audit */

export async function recordAudit(action: string, detail: Record<string, unknown>): Promise<void> {
  if (!redisEnabled) return;
  const entry = JSON.stringify({ action, detail, created_at: new Date().toISOString(), id: crypto.randomUUID() });
  await redisPipeline([
    ["LPUSH", AUDIT_LOG, entry],
    ["LTRIM", AUDIT_LOG, 0, AUDIT_LOG_SIZE - 1],
  ]).catch(() => undefined);
}

export async function recentAudit(limit = 100): Promise<{ action: string; detail: Record<string, unknown>; created_at: string; id?: string }[]> {
  if (!redisEnabled) return [];
  const values = (await redis<string[]>("LRANGE", AUDIT_LOG, 0, Math.max(limit - 1, 0))) ?? [];
  return values
    .map((value) => parse<{ action: string; detail: Record<string, unknown>; created_at: string; id?: string }>(value))
    .filter((row): row is { action: string; detail: Record<string, unknown>; created_at: string; id?: string } => Boolean(row));
}

/* --------------------------------------------------------------- summary */

export interface PlatformStats {
  users: number;
  activeUsers: number;
  keys: number;
  freeKeys: number;
  premiumKeys: number;
  expiredKeys: number;
  revokedKeys: number;
  requestsToday: number;
  topEndpoints: { endpoint: string; count: number }[];
}

export async function platformStats(): Promise<PlatformStats> {
  const [userRows, keyRows, requestsToday, topEndpoints] = await Promise.all([
    users.list().catch(() => []),
    apiKeys.listAll().catch(() => []),
    usage.totalToday().catch(() => 0),
    usage.topEndpoints(8).catch(() => []),
  ]);
  const now = Date.now();
  const expired = keyRows.filter((row) => row.status === "active" && row.expires_at && Date.parse(row.expires_at) <= now);
  return {
    users: userRows.length,
    activeUsers: userRows.filter((row) => row.status === "active").length,
    keys: keyRows.length,
    freeKeys: keyRows.filter((row) => row.type === "free").length,
    premiumKeys: keyRows.filter((row) => row.type === "premium").length,
    expiredKeys: expired.length,
    revokedKeys: keyRows.filter((row) => row.status === "revoked").length,
    requestsToday,
    topEndpoints,
  };
}

export { SESSION_SECONDS };
