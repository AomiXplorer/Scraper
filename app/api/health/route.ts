import { dbEnabled } from "@/lib/db";
import { storageEnabled } from "@/lib/storage";
import { cacheStats } from "@/lib/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return Response.json({
    ok: true,
    service: "scraper.aznime.com",
    time: new Date().toISOString(),
    database: dbEnabled,
    storage: storageEnabled,
    cache: cacheStats(),
  });
}
