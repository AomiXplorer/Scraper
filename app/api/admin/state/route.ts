import { isKryzenConfigured } from "@/lib/rest-api/server/providers/kryzen";
import { hasScraperFallback } from "@/lib/rest-api/scraper-support";
import { ENDPOINTS, CATEGORIES } from "@/lib/rest-api/catalog";
import { isSankaConfigured } from "@/lib/rest-api/clients/sanka-client";
import { requireAdmin } from "@/lib/auth";
import { db, dbEnabled } from "@/lib/db";
import { storageEnabled } from "@/lib/storage";
import { listScrapers } from "@/lib/registry";
import { redisEnabled, redisHost } from "@/lib/redis";
import { apiKeys, platformStats, recentAudit } from "@/lib/accounts/store";
import { viewKey } from "@/lib/accounts/types";
import { ApiError } from "@/lib/scraper/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json({ ok: false, error: error.message }, { status: error.status });
  }
  return Response.json({ ok: false, error: (error as Error).message }, { status: 500 });
}

export async function GET(): Promise<Response> {
  try {
    await requireAdmin();
    const scrapers = await listScrapers();
    let dbError: string | null = null;
    if (dbEnabled) {
      try {
        // Keep broken uploads manageable even when the registry cannot load them.
        const rows = await db.scrapers.list();
        for (const row of rows) {
          if (scrapers.some(item => item.origin === "database" && item.id === row.id)) continue;
          scrapers.push({
            id: row.id, slug: row.slug, version: row.version,
            meta: { slug: row.slug, version: row.version, name: row.name, description: row.description || "" },
            endpoints: Array.isArray(row.endpoints) ? row.endpoints : [],
            active: row.active, origin: "database",
            loadError: "Modul tidak dapat dimuat. Unggahan ini tetap bisa dihapus.",
          } as typeof scrapers[number]);
        }
      } catch (error) {
        dbError = (error as Error).message;
      }
    }

    let keys: unknown[] = [];
    let requests: unknown[] = [];
    let errors: unknown[] = [];
    let daily: { date: string; total: number; error: number; bySource: Record<string, number> }[] = [];

    if (dbEnabled) {
      try {
        [keys, requests, errors, daily] = await Promise.all([
          apiKeys.listAll(),
          db.logs.recentRequests(60),
          db.logs.recentErrors(30),
          db.stats.daily(2),
        ]);
      } catch (error) {
        dbError = (error as Error).message;
      }
    }

    const bySource = new Map<string, number>();
    let requests24h = 0;
    let errors24h = 0;
    for (const bucket of daily) {
      requests24h += bucket.total;
      errors24h += bucket.error;
      for (const [source, count] of Object.entries(bucket.bySource)) {
        bySource.set(source, (bySource.get(source) ?? 0) + count);
      }
    }

    const keyViews = (keys as Awaited<ReturnType<typeof apiKeys.listAll>>).map((record) => viewKey(record));
    const platform = await platformStats().catch(() => null);
    const audit = await recentAudit(40).catch(() => []);

    const avgMs = requests.length
      ? Math.round(
          requests.reduce<number>((total, row) => total + ((row as { took_ms: number }).took_ms ?? 0), 0) /
            requests.length
        )
      : 0;

    return Response.json({
      ok: true,
      restApi: { endpoints: ENDPOINTS.length, categories: CATEGORIES.length, sankaConfigured: isSankaConfigured(), pending: ENDPOINTS.filter(endpoint => endpoint.kryzenModel ? !isKryzenConfigured() : endpoint.sankaOnly && !isSankaConfigured() && !hasScraperFallback(endpoint.upstreamPath)).length },
      environment: {
        dbEnabled,
        storageEnabled,
        requireKey: process.env.REQUIRE_API_KEY === "true",
        redisHost: redisHost || null,
        sharedRateLimit: redisEnabled,
      },
      dbError,
      scrapers,
      keys: keyViews,
      platform,
      audit,
      requests,
      errors,
      stats: {
        requests24h,
        errors24h,
        avgMs,
        bySource: [...bySource.entries()]
          .map(([source, count]) => ({ source, count }))
          .sort((a, b) => b.count - a.count),
      },
    });
  } catch (error) {
    return fail(error);
  }
}
