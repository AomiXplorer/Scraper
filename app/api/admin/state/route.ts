import { ENDPOINTS, CATEGORIES } from "@/lib/rest-api/catalog";
import { isSankaConfigured } from "@/lib/rest-api/clients/sanka-client";
import { requireAdmin } from "@/lib/auth";
import { db, dbEnabled } from "@/lib/db";
import { storageEnabled } from "@/lib/storage";
import { listScrapers } from "@/lib/registry";
import { redisEnabled, redisHost } from "@/lib/redis";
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

    let keys: unknown[] = [];
    let requests: unknown[] = [];
    let errors: unknown[] = [];
    let daily: { date: string; total: number; error: number; bySource: Record<string, number> }[] = [];
    let dbError: string | null = null;

    if (dbEnabled) {
      try {
        [keys, requests, errors, daily] = await Promise.all([
          db.keys.list(),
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

    const avgMs = requests.length
      ? Math.round(
          requests.reduce<number>((total, row) => total + ((row as { took_ms: number }).took_ms ?? 0), 0) /
            requests.length
        )
      : 0;

    return Response.json({
      ok: true,
      restApi: { endpoints: ENDPOINTS.length, categories: CATEGORIES.length, sankaConfigured: isSankaConfigured(), pending: isSankaConfigured() ? 0 : ENDPOINTS.filter(endpoint => endpoint.sankaOnly).length },
      environment: {
        dbEnabled,
        storageEnabled,
        requireKey: process.env.REQUIRE_API_KEY === "true",
        redisHost: redisHost || null,
        sharedRateLimit: redisEnabled,
      },
      dbError,
      scrapers,
      keys,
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
