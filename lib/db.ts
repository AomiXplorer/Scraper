const SUPABASE_URL = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export const dbEnabled = Boolean(SUPABASE_URL && SERVICE_KEY);

async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!dbEnabled) throw new Error("Database is not configured");
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      authorization: `Bearer ${SERVICE_KEY}`,
      "content-type": "application/json",
      prefer: "return=representation",
      ...(init.headers as Record<string, string> | undefined),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Supabase ${response.status}: ${detail.slice(0, 240)}`);
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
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
      return rest<ScraperRow[]>("scrapers?select=*&order=created_at.asc");
    },
    async find(slug: string, version: string): Promise<ScraperRow | null> {
      const rows = await rest<ScraperRow[]>(
        `scrapers?select=*&slug=eq.${encodeURIComponent(slug)}&version=eq.${encodeURIComponent(version)}&limit=1`
      );
      return rows[0] ?? null;
    },
    async upsert(row: Partial<ScraperRow> & { slug: string; version: string; name: string }): Promise<ScraperRow> {
      const rows = await rest<ScraperRow[]>("scrapers?on_conflict=slug,version", {
        method: "POST",
        headers: { prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
      });
      return rows[0];
    },
    async update(id: string, patch: Partial<ScraperRow>): Promise<ScraperRow | null> {
      const rows = await rest<ScraperRow[]>(`scrapers?id=eq.${id}`, {
        method: "PATCH",
        body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
      });
      return rows[0] ?? null;
    },
    async remove(id: string): Promise<void> {
      await rest<void>(`scrapers?id=eq.${id}`, { method: "DELETE", headers: { prefer: "return=minimal" } });
    },
  },

  keys: {
    async list(): Promise<ApiKeyRow[]> {
      return rest<ApiKeyRow[]>("api_keys?select=*&order=created_at.desc");
    },
    async byHash(hash: string): Promise<ApiKeyRow | null> {
      const rows = await rest<ApiKeyRow[]>(
        `api_keys?select=*&key_hash=eq.${encodeURIComponent(hash)}&active=is.true&limit=1`
      );
      return rows[0] ?? null;
    },
    async create(row: { name: string; key_hash: string; prefix: string; rate_limit: number }): Promise<ApiKeyRow> {
      const rows = await rest<ApiKeyRow[]>("api_keys", { method: "POST", body: JSON.stringify(row) });
      return rows[0];
    },
    async revoke(id: string): Promise<void> {
      await rest<void>(`api_keys?id=eq.${id}`, {
        method: "PATCH",
        headers: { prefer: "return=minimal" },
        body: JSON.stringify({ active: false }),
      });
    },
    async touch(id: string): Promise<void> {
      await rest<void>(`api_keys?id=eq.${id}`, {
        method: "PATCH",
        headers: { prefer: "return=minimal" },
        body: JSON.stringify({ last_used_at: new Date().toISOString() }),
      });
    },
  },

  logs: {
    async request(row: Omit<RequestLogRow, "id" | "created_at">): Promise<void> {
      await rest<void>("request_logs", {
        method: "POST",
        headers: { prefer: "return=minimal" },
        body: JSON.stringify(row),
      });
    },
    async error(row: Omit<ErrorLogRow, "id" | "created_at">): Promise<void> {
      await rest<void>("error_logs", {
        method: "POST",
        headers: { prefer: "return=minimal" },
        body: JSON.stringify(row),
      });
    },
    async recentRequests(limit = 100): Promise<RequestLogRow[]> {
      return rest<RequestLogRow[]>(`request_logs?select=*&order=created_at.desc&limit=${limit}`);
    },
    async recentErrors(limit = 50): Promise<ErrorLogRow[]> {
      return rest<ErrorLogRow[]>(`error_logs?select=*&order=created_at.desc&limit=${limit}`);
    },
  },

  async audit(action: string, detail: Record<string, unknown>): Promise<void> {
    await rest<void>("admin_audit", {
      method: "POST",
      headers: { prefer: "return=minimal" },
      body: JSON.stringify({ action, detail }),
    });
  },
};
