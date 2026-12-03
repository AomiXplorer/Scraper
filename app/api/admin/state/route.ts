import { requireAdmin } from "@/lib/auth";
import { db, dbEnabled } from "@/lib/db";
import { storageEnabled } from "@/lib/storage";
import { listScrapers } from "@/lib/registry";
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
    let dbError: string | null = null;

    if (dbEnabled) {
      try {
        [keys, requests, errors] = await Promise.all([
          db.keys.list(),
          db.logs.recentRequests(60),
          db.logs.recentErrors(30),
        ]);
      } catch (error) {
        dbError = (error as Error).message;
      }
    }

    const today = requests.filter((row) => {
      const created = new Date((row as { created_at: string }).created_at).getTime();
      return Date.now() - created < 24 * 60 * 60 * 1000;
    });

    const bySource = new Map<string, number>();
    for (const row of today) {
      const source = (row as { source: string | null }).source ?? "unknown";
      bySource.set(source, (bySource.get(source) ?? 0) + 1);
    }

    return Response.json({
      ok: true,
      environment: { dbEnabled, storageEnabled, requireKey: process.env.REQUIRE_API_KEY === "true" },
      dbError,
      scrapers,
      keys,
      requests,
      errors,
      stats: {
        requests24h: today.length,
        errors24h: today.filter((row) => ((row as { status: number }).status ?? 200) >= 400).length,
        avgMs: today.length
          ? Math.round(
              today.reduce<number>((total, row) => total + ((row as { took_ms: number }).took_ms ?? 0), 0) /
                today.length
            )
          : 0,
        bySource: [...bySource.entries()].map(([source, count]) => ({ source, count })),
      },
    });
  } catch (error) {
    return fail(error);
  }
}
