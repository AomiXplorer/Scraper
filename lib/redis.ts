type Command = (string | number)[];

function normalizeRestUrl(value: string): string {
  if (!value) return "";
  if (value.startsWith("redis://") || value.startsWith("rediss://")) {
    try {
      return `https://${new URL(value).hostname}`;
    } catch {
      return "";
    }
  }
  return value.replace(/\/+$/, "");
}

function tokenFromUrl(value: string): string {
  if (!value.startsWith("redis://") && !value.startsWith("rediss://")) return "";
  try {
    return decodeURIComponent(new URL(value).password);
  } catch {
    return "";
  }
}

const RAW_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_URL || "";
const LEGACY = process.env.UPSTASH_REDIS_URL || "";

export const redisUrl = normalizeRestUrl(RAW_URL);
export const redisToken =
  process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || tokenFromUrl(LEGACY);

export const redisEnabled = Boolean(redisUrl && redisToken);
export const redisHost = redisUrl.replace(/^https?:\/\//, "");

function assertConfigured(): void {
  if (!redisEnabled) throw new Error("Redis is not configured. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.");
}

async function post(path: string, commands: Command[] | Command): Promise<unknown> {
  assertConfigured();
  const response = await fetch(`${redisUrl}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${redisToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(commands),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Redis ${response.status}: ${detail.slice(0, 200)}`);
  }

  return response.json();
}

export async function redis<T = unknown>(...args: Command): Promise<T> {
  const payload = (await post("", args)) as { result?: T; error?: string };
  if (payload.error) throw new Error(payload.error);
  return payload.result as T;
}

export async function redisPipeline(commands: Command[]): Promise<unknown[]> {
  if (commands.length === 0) return [];
  const payload = await post("/pipeline", commands);
  if (!Array.isArray(payload)) {
    const error = (payload as { error?: string }).error;
    throw new Error(error ?? "Unexpected Redis pipeline response");
  }
  return payload.map((entry) => {
    const item = entry as { result?: unknown; error?: string };
    if (item.error) throw new Error(item.error);
    return item.result;
  });
}
