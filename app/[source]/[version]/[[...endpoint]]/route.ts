import { after } from "next/server";
import { getScraper } from "@/lib/registry";
import { buildInput, matchEndpoint, runEndpoint } from "@/lib/runner";
import { ApiError } from "@/lib/scraper/errors";
import { failure, success } from "@/lib/http/envelope";
import { authenticate, clientIp, hashIp } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { db, dbEnabled } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 30;
export const dynamic = "force-dynamic";

const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "content-type, x-api-key, authorization",
  "access-control-max-age": "86400",
};

function jsonResponse(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
      ...CORS,
      ...headers,
    },
  });
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS });
}

interface RouteParams {
  params: Promise<{ source: string; version: string; endpoint?: string[] }>;
}

export async function GET(request: Request, context: RouteParams): Promise<Response> {
  const started = Date.now();
  const { source, version, endpoint } = await context.params;
  const url = new URL(request.url);
  const segments = endpoint ?? [];
  const endpointLabel = segments.length ? `/${segments.join("/")}` : "/";

  let auth: Awaited<ReturnType<typeof authenticate>> | null = null;

  try {
    auth = await authenticate(request);
    const ip = clientIp(request);
    const limit = await rateLimit(`req:${auth.keyPrefix ?? ip}`, auth.rateLimit);
    if (!limit.allowed) {
      throw new ApiError("RATE_LIMITED", "Too many requests for this window", {
        hint: `Limit is ${limit.limit} requests per minute. Retry after ${new Date(limit.resetAt).toISOString()}.`,
      });
    }

    const scraper = await getScraper(source, version);
    if (!scraper) {
      throw new ApiError("NOT_FOUND", `No scraper registered at ${source}/${version}`, {
        hint: "GET /api/index lists every scraper and endpoint.",
      });
    }
    if (!scraper.active) {
      throw new ApiError("SCRAPER_DISABLED", `${source}/${version} is registered but switched off`, {
        hint: "The owner can enable it from the admin dashboard.",
      });
    }

    if (segments.length === 0) {
      return jsonResponse(
        success(
          scraper.slug,
          scraper.version,
          "/",
          {
            scraper: scraper.meta,
            endpoints: scraper.endpoints.map((item) => ({
              id: item.id,
              method: item.method,
              path: `/${scraper.slug}/${scraper.version}${item.path}`,
              title: item.title,
            })),
          },
          { cached: false, tookMs: Date.now() - started }
        ),
        200,
        { "cache-control": "public, max-age=60, s-maxage=300" }
      );
    }

    const match = matchEndpoint(scraper, segments);
    if (!match) {
      throw new ApiError("NOT_FOUND", `No endpoint ${endpointLabel} on ${source}/${version}`, {
        details: scraper.endpoints.map((item) => `/${source}/${version}${item.path}`),
        hint: "Check the endpoint list in the docs.",
      });
    }

    const input = buildInput(match.endpoint, match.pathParams, url.searchParams);
    const result = await runEndpoint(scraper, match.endpoint, input);
    const tookMs = Date.now() - started;

    if (dbEnabled && auth.keyId) {
      after(async () => {
        await db.keys.touch(auth?.keyId ?? "").catch(() => undefined);
      });
    }

    if (dbEnabled) {
      after(async () => {
        await db.logs
          .request({
            source: scraper.slug,
            version: scraper.version,
            endpoint: match.endpoint.id,
            status: 200,
            took_ms: tookMs,
            cached: result.cached,
            key_prefix: auth?.keyPrefix ?? null,
            ip_hash: hashIp(clientIp(request)),
            user_agent: request.headers.get("user-agent")?.slice(0, 200) ?? null,
          })
          .catch(() => undefined);
      });
    }

    const ttl = Math.min(Math.max(match.endpoint.cacheSeconds ?? 60, 0), 3600);

    return jsonResponse(
      success(scraper.slug, scraper.version, match.endpoint.id, result.data, {
        cached: result.cached,
        tookMs,
      }),
      200,
      {
        "cache-control": ttl > 0 ? `public, max-age=${ttl}, s-maxage=${ttl * 2}, stale-while-revalidate=${ttl}` : "no-store",
        "x-cache": result.cached ? "HIT" : "MISS",
        "x-took-ms": String(tookMs),
        "x-source": `${scraper.slug}/${scraper.version}`,
        "x-ratelimit-limit": String(auth.rateLimit),
        "x-ratelimit-remaining": String(limit.remaining),
      }
    );
  } catch (error) {
    const apiError =
      error instanceof ApiError
        ? error
        : new ApiError("INTERNAL", error instanceof Error ? error.message.slice(0, 200) : "Unexpected error");

    const tookMs = Date.now() - started;
    const { status, body } = failure(apiError, {
      source: source ?? null,
      version: version ?? null,
      endpoint: endpointLabel,
      tookMs,
    });

    if (dbEnabled && apiError.code !== "UNAUTHORIZED" && apiError.code !== "NOT_FOUND") {
      after(async () => {
        await db.logs
          .error({
            source: source ?? null,
            version: version ?? null,
            endpoint: endpointLabel,
            code: apiError.code,
            message: apiError.message,
          })
          .catch(() => undefined);
      });
    }

    if (status >= 500) console.error("api:", apiError.code, apiError.message);

    return jsonResponse(body, status, {
      "cache-control": "no-store",
      "x-took-ms": String(tookMs),
    });
  }
}
