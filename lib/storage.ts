import { redis, redisEnabled } from "@/lib/redis";

export const storageEnabled = redisEnabled;

function sourceKey(path: string): string {
  return `scr:source:${path}`;
}

export async function uploadScraperSource(path: string, source: string): Promise<void> {
  if (!redisEnabled) throw new Error("Redis is not configured");
  await redis("SET", sourceKey(path), source);
}

export async function readScraperSource(path: string): Promise<string> {
  if (!redisEnabled) throw new Error("Redis is not configured");
  const source = await redis<string | null>("GET", sourceKey(path));
  if (!source) throw new Error(`No stored source at ${path}`);
  return source;
}

export async function deleteScraperSource(path: string): Promise<void> {
  if (!redisEnabled) return;
  await redis("DEL", sourceKey(path));
}
