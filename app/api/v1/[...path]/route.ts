import { after } from "next/server";
import { findEndpoint } from "@/lib/rest-api/server/services/registry";
import { resolveProvider, type RequestedProvider } from "@/lib/rest-api/server/services/provider-resolver";
import { validateParams } from "@/lib/rest-api/validation";
import { assertSafeUrl } from "@/lib/rest-api/security/url-guard";
import { assertPublicHost } from "@/lib/net/guard";
import { withRestRequest } from "@/lib/rest-api/network";
import { jsonErr, jsonOk } from "@/lib/rest-api/response";
import { clientIp, hashIp } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { db, dbEnabled } from "@/lib/db";
import { ApiError } from "@/lib/scraper/errors";
import { ApiAccessError, authorizeApiRequest, quotaHeaders, recordGrantUsage } from "@/lib/accounts/access";
import type { AccessGrant } from "@/lib/accounts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type, x-api-key, authorization", "access-control-max-age": "86400" };
const URLISH = /^(url|link|.*_?url.*|image.*|avatar.*|background.*|.*photo.*|guildicon)$/i;
type Context = { params: Promise<{ path: string[] }> };

function cors<T extends Response>(response: T, extra: Record<string, string> = {}): T {
  for (const [key, value] of Object.entries(CORS)) response.headers.set(key, value);
  for (const [key, value] of Object.entries(extra)) response.headers.set(key, value);
  response.headers.set("x-content-type-options", "nosniff");
  if (!response.headers.has("cache-control")) response.headers.set("cache-control", "no-store");
  return response;
}

async function handle(request: Request, context: Context): Promise<Response> {
  const started = Date.now(), { path } = await context.params;
  const label = `/api/v1/${path.join("/")}`;
  const endpoint = findEndpoint(path);
  const ip = clientIp(request);
  let status = 500;
  let rate: { limit: number; remaining: number } | undefined;
  let grant: AccessGrant | null = null;

  const extraHeaders = (): Record<string, string> => ({
    ...(rate ? { "x-ratelimit-limit": String(rate.limit), "x-ratelimit-remaining": String(rate.remaining) } : {}),
    ...(grant ? quotaHeaders(grant.quota) : {}),
  });
  const reply = <T extends Response>(response: T): T => cors(response, extraHeaders());

  try {
    if (!endpoint) {
      status = 404;
      return reply(jsonErr(404, "ENDPOINT_NOT_FOUND", "Endpoint tidak ditemukan."));
    }

    try {
      grant = await authorizeApiRequest(request, endpoint.id);
    } catch (error) {
      if (error instanceof ApiAccessError) {
        status = error.status;
        return cors(jsonErr(status, error.code, error.message, error.details), error.headers ?? {});
      }
      throw error;
    }

    const limit = await rateLimit(`req:${grant.keyId ?? grant.keyPrefix ?? ip}`, grant.rateLimit);
    rate = limit;
    if (!limit.allowed) {
      status = 429;
      const response = jsonErr(429, "RATE_LIMITED", "Terlalu banyak request. Coba lagi sebentar.");
      response.headers.set("retry-after", "60");
      return reply(response);
    }

    let search: URLSearchParams;
    if (request.method === "POST") {
      const raw = await request.text();
      if (Buffer.byteLength(raw) > 16 * 1024) { status = 400; return reply(jsonErr(400, "BODY_TOO_LARGE", "Body maksimal 16 KB.")); }
      let body: unknown;
      try { body = JSON.parse(raw || "{}"); } catch { status = 400; return reply(jsonErr(400, "VALIDATION_ERROR", "Body harus berupa JSON valid.")); }
      if (!body || typeof body !== "object" || Array.isArray(body)) { status = 400; return reply(jsonErr(400, "VALIDATION_ERROR", "Body harus berupa object JSON.")); }
      search = new URLSearchParams();
      for (const [key, value] of Object.entries(body)) {
        if (!["string", "number", "boolean"].includes(typeof value)) { status = 400; return reply(jsonErr(400, "VALIDATION_ERROR", `Parameter ${key} harus berupa teks, angka, atau boolean.`)); }
        search.set(key, String(value));
      }
    } else search = new URL(request.url).searchParams;
    search.delete("apikey"); // Authentication only; never validate or forward the secret upstream.
    const provider = search.get("provider"); search.delete("provider");
    if (provider && provider !== "primary" && provider !== "sanka") { status = 400; return reply(jsonErr(400, "VALIDATION_ERROR", "Provider harus primary atau sanka.")); }
    const { values, errors } = validateParams(endpoint, search);
    if (Object.keys(errors).length) { status = 400; return reply(jsonErr(400, "VALIDATION_ERROR", "Periksa parameter request-mu.", errors)); }
    for (const [key, value] of Object.entries(values)) {
      if (URLISH.test(key) && (/^(url|link)$/i.test(key) || /^[a-z][a-z0-9+.-]*:/i.test(value))) {
        const check = assertSafeUrl(value);
        if (!check.ok) { status = 400; return reply(jsonErr(400, "URL_REJECTED", check.reason)); }
        try { await assertPublicHost(new URL(value).hostname); } catch { status = 400; return reply(jsonErr(400, "URL_REJECTED", "URL menuju host yang tidak dapat diakses publik.")); }
      }
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const deadline = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { controller.abort(); reject(new ApiError("SOURCE_TIMEOUT", "Sumber tidak menjawab dalam batas waktu.")); }, 55_000); });
    try {
      const outcome = await Promise.race([withRestRequest(AbortSignal.any([request.signal, controller.signal]), () => resolveProvider(endpoint, values, { method: request.method as "GET" | "POST", requested: (provider || undefined) as RequestedProvider, pathLabel: label, startedAt: started })), deadline]);
      const { provider: _private, ...meta } = outcome.meta;
      if (outcome.kind === "error") { status = outcome.status; return reply(jsonErr(status, outcome.code, outcome.message, undefined, { ...meta, path: label, time_ms: Date.now() - started })); }
      status = 200;
      if (outcome.binary) {
        const type = outcome.binary.contentType.split(";")[0].trim().toLowerCase();
        if (!/^(image\/|audio\/|video\/|application\/(octet-stream|pdf|zip|gzip|x-zip-compressed)$)/.test(type)) {
          status = 502;
          return reply(jsonErr(502, "UPSTREAM_INVALID_RESPONSE", "Sumber mengembalikan format respons yang tidak didukung."));
        }
        return reply(new Response(new Blob([new Uint8Array(outcome.binary.bytes)]), { headers: {
          "content-type": outcome.binary.contentType, "cache-control": "public, max-age=3600", "x-time-ms": String(Date.now() - started),
          "content-security-policy": "default-src 'none'; sandbox",
          ...(!/^(image\/(?!svg\+xml)|audio\/|video\/)/.test(type) ? { "content-disposition": "attachment" } : {}),
        } }));
      }
      return reply(jsonOk(outcome.data, "Request berhasil", { ...meta, path: label, time_ms: Date.now() - started }));
    } finally { clearTimeout(timer!); controller.abort(); }
  } catch (error) {
    const failure = error instanceof ApiError ? error : new ApiError("SOURCE_ERROR", "Layanan sumber gagal memproses request.");
    status = failure.status; return reply(jsonErr(status, failure.code, failure.message));
  } finally {
    if (dbEnabled) {
      const usedGrant = grant as AccessGrant | null;
      after(async () => {
        if (usedGrant) await recordGrantUsage(usedGrant, ip);
        await db.logs.request({
          source: "rest-api",
          version: "v1",
          endpoint: endpoint?.id ?? path.join("/"),
          status,
          took_ms: Date.now() - started,
          cached: false,
          key_prefix: usedGrant?.keyPrefix ?? null,
          ip_hash: hashIp(ip),
          user_agent: request.headers.get("user-agent")?.slice(0, 200) ?? null,
        }).catch(() => undefined);
      });
    }
  }
}
export const GET = handle;
export const POST = handle;
export async function OPTIONS(): Promise<Response> { return cors(new Response(null, { status: 204 })); }

async function unsupported(): Promise<Response> { return cors(jsonErr(405, "METHOD_NOT_ALLOWED", "Gunakan GET atau POST.")); }
export const PUT = unsupported;
export const PATCH = unsupported;
export const DELETE = unsupported;
export async function HEAD(): Promise<Response> { return cors(new Response(null, { status: 405 })); }
