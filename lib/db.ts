import crypto from "node:crypto";
import { redis, redisEnabled as enabled, redisPipeline } from "@/lib/redis";

export const dbEnabled = enabled;

const SCRAPER_SET = "scr:scrapers";
const KEY_SET = "scr:keys";
const REQUEST_LOG = "scr:logs:requests";
const ERROR_LOG = "scr:logs:errors";
const AUDIT_LOG = "scr:logs:audit";

const REQUEST_LOG_SIZE = 500;
const ERROR_LOG_SIZE = 200;
const AUDIT_LOG_SIZE = 200;

function scraperKey(id: string): string {
  return `scr:scraper:${id}`;
}

function keyKey(id: string): string {
  return `scr:key:${id}`;
}

function hashKey(hash: string): string {
  return `scr:key:hash:${hash}`;
}

function sourceKey(path: string): string {
  return `scr:source:${path}`;
}

function statsKey(date: string): string {
  return `scr:stats:${date}`;
}

function day(offset = 0): string {
  const date = new Date(Date.now() - offset * 86_400_000);
  return date.toISOString().slice(0, 10);
}

function parse<T>(value: unknown): T | null {
  if (typeof value !== "string" || !value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export interface ScraperRow {
  id: string;
  slug: string;
  version: string;
  name: string;
  description: string | null;
  source_path: string | null;
  endpoints: unknown;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApiKeyRow {
  id: string;
  name: string;
  key_hash: string;
  prefix: string;
  scopes: string[] | null;
  rate_limit: number;
  active: boolean;
  created_at: string;
  last_used_at: string | null;
}

export interface RequestLogRow {
  id: number;
  source: string | null;
  version: string | null;
  endpoint: string | null;
  status: number;
  took_ms: number;
  cached: boolean;
  key_prefix: string | null;
  ip_hash: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface ErrorLogRow {
  id: number;
  source: string | null;
  version: string | null;
  endpoint: string | null;
  code: string;
  message: string;
  created_at: string;
}

export const db = {
  scrapers: {
    async list(): Promise<ScraperRow[]> {
      if (!dbEnabled) return [];
      const ids = (await redis<string[]>("SMEMBERS", SCRAPER_SET)) ?? [];
      if (ids.length === 0) return [];
      const values = await redisPipeline(ids.map((id) => ["GET", scraperKey(id)]));
      const rows = values.map((value) => parse<ScraperRow>(value)).filter((row): row is ScraperRow => Boolean(row));
      return rows.sort((a, b) => a.created_at.localeCompare(b.created_at));
    },

    async find(slug: string, version: string): Promise<ScraperRow | null> {
      if (!dbEnabled) return null;
      return parse<ScraperRow>(await redis("GET", scraperKey(`${slug}:${version}`)));
    },

    async upsert(row: Partial<ScraperRow> & { slug: string; version: string; name: string }): Promise<ScraperRow> {
      if (!dbEnabled) throw new Error("Redis is not configured");
      const id = `${row.slug}:${row.version}`;
      const existing = parse<ScraperRow>(await redis("GET", scraperKey(id)));
      const now = new Date().toISOString();
      const next: ScraperRow = {
        id,
        slug: row.slug,
        version: row.version,
        name: row.name,
        description: row.description ?? existing?.description ?? null,
        source_path: row.source_path ?? existing?.source_path ?? null,
        endpoints: row.endpoints ?? existing?.endpoints ?? [],
        active: row.active ?? existing?.active ?? true,
        created_at: existing?.created_at ?? now,
        updated_at: now,
      };
      await redisPipeline([
        ["SET", scraperKey(id), JSON.stringify(next)],
        ["SADD", SCRAPER_SET, id],
      ]);
      return next;
    },

    async update(id: string, patch: Partial<ScraperRow>): Promise<ScraperRow | null> {
      if (!dbEnabled) throw new Error("Redis is not configured");
      const existing = parse<ScraperRow>(await redis("GET", scraperKey(id)));
      if (!existing) return null;
      const next: ScraperRow = { ...existing, ...patch, id: existing.id, updated_at: new Date().toISOString() };
      await redis("SET", scraperKey(id), JSON.stringify(next));
      return next;
    },

    async remove(id: string): Promise<void> {
      if (!dbEnabled) throw new Error("Redis is not configured");
      const existing = parse<ScraperRow>(await redis("GET", scraperKey(id)));
      const commands: (string | number)[][] = [
        ["DEL", scraperKey(id)],
        ["SREM", SCRAPER_SET, id],
      ];
      if (existing?.source_path) commands.push(["DEL", sourceKey(existing.source_path)]);
      await redisPipeline(commands);
    },
  },

  keys: {
    async list(): Promise<ApiKeyRow[]> {
      if (!dbEnabled) return [];
      const ids = (await redis<string[]>("SMEMBERS", KEY_SET)) ?? [];
      if (ids.length === 0) return [];
      const values = await redisPipeline(ids.map((id) => ["GET", keyKey(id)]));
      return values
        .map((value) => parse<ApiKeyRow>(value))
        .filter((row): row is ApiKeyRow => Boolean(row))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },

    async byHash(hash: string): Promise<ApiKeyRow | null> {
      if (!dbEnabled) return null;
      const id = await redis<string | null>("GET", hashKey(hash));
      if (!id) return null;
      const row = parse<ApiKeyRow>(await redis("GET", keyKey(id)));
      return row && row.active ? row : null;
    },

    async create(row: { name: string; key_hash: string; prefix: string; rate_limit: number }): Promise<ApiKeyRow> {
      if (!dbEnabled) throw new Error("Redis is not configured");
      const record: ApiKeyRow = {
        id: crypto.randomUUID(),
        name: row.name,
        key_hash: row.key_hash,
        prefix: row.prefix,
        scopes: null,
        rate_limit: row.rate_limit,
        active: true,
        created_at: new Date().toISOString(),
        last_used_at: null,
      };
      await redisPipeline([
        ["SET", keyKey(record.id), JSON.stringify(record)],
        ["SADD", KEY_SET, record.id],
        ["SET", hashKey(row.key_hash), record.id],
      ]);
      return record;
    },

    async revoke(id: string): Promise<void> {
      if (!dbEnabled) throw new Error("Redis is not configured");
      const existing = parse<ApiKeyRow>(await redis("GET", keyKey(id)));
      if (!existing) return;
      const next: ApiKeyRow = { ...existing, active: false };
      await redisPipeline([
        ["SET", keyKey(id), JSON.stringify(next)],
        ["DEL", hashKey(existing.key_hash)],
      ]);
    },

    async touch(id: string): Promise<void> {
      if (!dbEnabled || !id) return;
      const existing = parse<ApiKeyRow>(await redis("GET", keyKey(id)));
      if (!existing) return;
      const last = existing.last_used_at ? Date.parse(existing.last_used_at) : 0;
      if (Date.now() - last < 60_000) return;
      await redis("SET", keyKey(id), JSON.stringify({ ...existing, last_used_at: new Date().toISOString() }));
    },
  },

  logs: {
    async request(row: Omit<RequestLogRow, "id" | "created_at">): Promise<void> {
      if (!dbEnabled) return;
      const record: RequestLogRow = {
        ...row,
        id: Date.now(),
        created_at: new Date().toISOString(),
      };
      const date = day();
      const bucket = statsKey(date);
      await redisPipeline([
        ["LPUSH", REQUEST_LOG, JSON.stringify(record)],
        ["LTRIM", REQUEST_LOG, 0, REQUEST_LOG_SIZE - 1],
        ["HINCRBY", bucket, "total", 1],
        ["HINCRBY", bucket, row.status >= 400 ? "error" : "ok", 1],
        ["HINCRBY", bucket, `source:${row.source ?? "unknown"}`, 1],
        ["EXPIRE", bucket, 60 * 60 * 24 * 35],
      ]);
    },

    async error(row: Omit<ErrorLogRow, "id" | "created_at">): Promise<void> {
      if (!dbEnabled) return;
      const record: ErrorLogRow = {
        ...row,
        id: Date.now(),
        created_at: new Date().toISOString(),
      };
      await redisPipeline([
        ["LPUSH", ERROR_LOG, JSON.stringify(record)],
        ["LTRIM", ERROR_LOG, 0, ERROR_LOG_SIZE - 1],
      ]);
    },

    async recentRequests(limit = 100): Promise<RequestLogRow[]> {
      if (!dbEnabled) return [];
      const values = (await redis<string[]>("LRANGE", REQUEST_LOG, 0, Math.max(limit - 1, 0))) ?? [];
      return values.map((value) => parse<RequestLogRow>(value)).filter((row): row is RequestLogRow => Boolean(row));
    },

    async recentErrors(limit = 50): Promise<ErrorLogRow[]> {
      if (!dbEnabled) return [];
      const values = (await redis<string[]>("LRANGE", ERROR_LOG, 0, Math.max(limit - 1, 0))) ?? [];
      return values.map((value) => parse<ErrorLogRow>(value)).filter((row): row is ErrorLogRow => Boolean(row));
    },

    async recentAudit(limit = 50): Promise<{ action: string; detail: Record<string, unknown>; created_at: string }[]> {
      if (!dbEnabled) return [];
      const values = (await redis<string[]>("LRANGE", AUDIT_LOG, 0, Math.max(limit - 1, 0))) ?? [];
      return values
        .map((value) => parse<{ action: string; detail: Record<string, unknown>; created_at: string }>(value))
        .filter((row): row is { action: string; detail: Record<string, unknown>; created_at: string } => Boolean(row));
    },
  },

  stats: {
    async daily(days = 2): Promise<{ date: string; total: number; error: number; bySource: Record<string, number> }[]> {
      if (!dbEnabled) return [];
      const dates = Array.from({ length: days }, (_, index) => day(index));
      const values = await redisPipeline(dates.map((date) => ["HGETALL", statsKey(date)]));
      return dates.map((date, index) => {
        const flat = (values[index] as string[] | null) ?? [];
        const bySource: Record<string, number> = {};
        let total = 0;
        let error = 0;
        for (let i = 0; i < flat.length; i += 2) {
          const field = flat[i];
          const value = Number(flat[i + 1]) || 0;
          if (field === "total") total = value;
          else if (field === "error") error = value;
          else if (field === "ok") continue;
          else if (field.startsWith("source:")) bySource[field.slice(7)] = value;
        }
        return { date, total, error, bySource };
      });
    },
  },

  async audit(action: string, detail: Record<string, unknown>): Promise<void> {
    if (!dbEnabled) return;
    await redisPipeline([
      ["LPUSH", AUDIT_LOG, JSON.stringify({ action, detail, created_at: new Date().toISOString() })],
      ["LTRIM", AUDIT_LOG, 0, AUDIT_LOG_SIZE - 1],
    ]);
  },
};
