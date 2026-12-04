import "server-only";
import { runKryzen } from "@/lib/rest-api/server/providers/kryzen";
import { hasScraperFallback } from "@/lib/rest-api/scraper-support";
import { ENDPOINTS } from "@/lib/rest-api/catalog";
import { callUpstream, UPSTREAM_MAX_BYTES } from "@/lib/rest-api/server/providers/primary";
import { callSanka, isSankaConfigured, type SankaTransportResult } from "@/lib/rest-api/clients/sanka-client";
import { scrapeFallback } from "@/lib/rest-api/server/scrapr-fallback";
import { nsfwPick, NSFW_CATEGORY_KEYS } from "@/lib/rest-api/server/providers/nsfw-local";
import { runMangadex, MangadexInputError } from "@/lib/rest-api/server/providers/mangadex";
import { runTool, ToolInputError } from "@/lib/rest-api/server/providers/tools-scrape";
import { randomCatImage, randomNekoImage } from "@/lib/rest-api/server/providers/rand-images";
import { fetchSfmRandom } from "@/lib/rest-api/server/providers/sfm-scrape";
import type { EndpointDefinition } from "@/lib/rest-api/types";

/**
 * Provider Resolver — memilih dan mengeksekusi sumber data untuk sebuah
 * endpoint sesuai urutan prioritas, TANPA mengubah perilaku default endpoint
 * lama (primary tetap sumber utama; Sanka hanya fallback / pilihan eksplisit).
 *
 * Urutan kandidat:
 *   default  : primary -> jalur fallback primary -> sanka (bila terpasang) -> scrapr
 *   ?provider=sanka  : sanka saja
 *   ?provider=primary: primary (+ jalur fallback & scrapr) — perilaku lama
 *   sankaOnly        : sanka -> scrapr bila tersedia (tanpa primary)
 */

export type RequestedProvider = "primary" | "sanka" | undefined;

export type ProviderOutcome =
  /** Sukses terstandarisasi, siap dibungkus jsonOk. */
  | {
      kind: "success";
      provider: "primary" | "sanka" | "scrapr" | "kryzen";
      data: unknown;
      timeMs: number;
      binary?: { bytes: Uint8Array; contentType: string };
      meta: Record<string, unknown>;
    }
  /** Kegagalan terstandarisasi — error provider TIDAK pernah disamarkan sebagai sukses. */
  | {
      kind: "error";
      provider: "primary" | "sanka" | "kryzen";
      status: number;
      code: string;
      message: string;
      timeMs: number;
      meta: Record<string, unknown>;
    };


/**
 * Bersihkan penyebutan brand sumber dari teks hasil AI percakapan.
 * Hanya diterapkan pada data string (teks chat), bukan objek berisi URL
 * (agar link hasil tidak rusak). Server-side, tanpa jejak di output.
 */
function scrubAiText(text: string): string {
  return text
    .replace(/sanka\s+vollerei/gi, "pengembang")
    .replace(/sankavollerei/gi, "pengembang")
    .replace(/sanka/gi, "pengembang");
}

/** Jalur fallback primary yang sudah ada (path alternatif di upstream utama). */
const PRIMARY_FALLBACK_PATHS: Record<string, string[]> = {
  "/api/d/tiktok": ["/api/d/tiktok/v2", "/api/d/savefrom"],
  "/api/d/douyin": ["/api/d/savefrom"],
};

type TransportResult =
  | Awaited<ReturnType<typeof callUpstream>>
  | SankaTransportResult;

const MEDIA_TYPE = /^(image\/|audio\/|video\/|application\/(octet-stream|pdf|zip|gzip|x-zip-compressed)(?:;|$))/i;
function recoverable(t: TransportResult, outcome?: ProviderOutcome): boolean {
  if ("tooLarge" in t && t.tooLarge) return false;
  return (t.status >= 400 && t.status !== 400 && t.status !== 422) || (t.ok && outcome?.kind === "error" && outcome.status >= 500);
}

interface SankaEnvelope {
  status?: boolean | string;
  success?: boolean;
  creator?: string;
  result?: unknown;
  data?: unknown;
  error?: string;
  message?: string;
  code?: number | string;
  [k: string]: unknown;
}

/**
 * Normalisasi response JSON Sanka menjadi outcome terstandarisasi.
 * status:false / HTTP >= 400 -> error (tidak pernah dibungkus jadi sukses).
 */
function normalizeSankaJson(
  raw: string,
  httpStatus: number,
  timeMs: number,
  pathLabel: string,
): ProviderOutcome {
  let body: SankaEnvelope | null = null;
  let parseFailed = false;
  try {
    body = JSON.parse(raw) as SankaEnvelope;
  } catch {
    parseFailed = true;
  }

  const meta = { path: pathLabel, provider: "sanka", upstream_status: httpStatus, time_ms: timeMs };

  if (parseFailed) {
    return {
      kind: "error", provider: "sanka", status: 502, code: "PROVIDER_INVALID_RESPONSE",
      message: "Response provider tidak valid.", timeMs, meta,
    };
  }

  const bodyOk = body !== null && (body.status === true || body.status === "success" || body.success === true);

  if (!bodyOk || httpStatus >= 400) {
    const rawMessage = body?.error ?? body?.message ?? "Provider gagal memproses request.";
    const message =
      typeof rawMessage === "string"
        ? rawMessage
        : JSON.stringify(rawMessage) || "Provider gagal memproses request.";
    const status = httpStatus >= 400 ? httpStatus : 502;
    return {
      kind: "error", provider: "sanka", status,
      code: status >= 500 ? "PROVIDER_ERROR" : "PROVIDER_REJECTED",
      message, timeMs, meta,
    };
  }

  // Sukses: ekstrak result/data, atau seluruh body minus envelope Sanka.
  let data: unknown;
  if (body && ("result" in body)) data = body.result;
  else if (body && "data" in body) data = body.data;
  else {
    const { status: _s, creator: _c, ...rest } = body ?? {};
    data = rest;
  }
  if (data === null || data === undefined) return {
    kind: "error", provider: "sanka", status: 502, code: "PROVIDER_INVALID_RESPONSE",
    message: "Provider tidak mengembalikan data.", timeMs, meta,
  };
  return { kind: "success", provider: "sanka", data, timeMs, meta };
}

/**
 * Eksekusi rantai kandidat provider untuk satu request yang sudah tervalidasi.
 * Mengembalikan outcome terstandarisasi (sukses atau error) — termasuk
 * fallback scrapr bila semua provider gagal sisi-server.
 */
export async function resolveProvider(
  endpoint: EndpointDefinition,
  values: Record<string, string>,
  opts: { method: "GET" | "POST"; requested: RequestedProvider; pathLabel: string; startedAt: number },
): Promise<ProviderOutcome> {
  const { method, requested, pathLabel, startedAt } = opts;
  if (endpoint.kryzenModel) {
    if (requested === "sanka") return {
      kind: "error", provider: "kryzen", status: 503, code: "PROVIDER_UNAVAILABLE",
      message: "Model ini menggunakan sumber Kryzen dan tidak tersedia melalui Sanka.", timeMs: Date.now() - startedAt,
      meta: { path: pathLabel, time_ms: Date.now() - startedAt },
    };
    return runKryzen(endpoint.kryzenModel, values, { timeoutMs: endpoint.timeoutMs, pathLabel, startedAt });
  }
  const scrapeReady = hasScraperFallback(endpoint.upstreamPath, values);
  const scrapeDeadline = startedAt + 52000;
  const primaryDeadline = startedAt + 16000;
  const sankaReady = isSankaConfigured() && Boolean(endpoint.sanka);
  if ((requested === "sanka" || endpoint.sankaOnly) && !sankaReady && (requested === "sanka" || !scrapeReady)) return {
    kind: "error", provider: "sanka", status: 503, code: "PROVIDER_UNAVAILABLE",
    message: "Sumber endpoint ini belum dikonfigurasi.", timeMs: Date.now() - startedAt,
    meta: { path: pathLabel, time_ms: Date.now() - startedAt },
  };
  const explicitSanka = requested === "sanka" && sankaReady;
  const sankaFirst = endpoint.sankaOnly === true || explicitSanka;

  // ---- tahap 0: sumber lokal NSFW (data JSON self-hosted owner) ----
  // Dipanggang di bundle, tidak bisa gagal karena jaringan upstream.
  if (endpoint.nsfwLocal) {
    const picked = nsfwPick(endpoint.nsfwLocal);
    if (picked) {
      return {
        kind: "success", provider: "scrapr",
        data: { category: picked.category, label: picked.label, url: picked.url, total: picked.total },
        timeMs: Date.now() - startedAt,
        meta: { path: pathLabel, upstream_status: 200, time_ms: Date.now() - startedAt },
      };
    }
    return {
      kind: "error", provider: "primary", status: 400, code: "VALIDATION_ERROR",
      message: `Kategori tidak dikenal. Pilihan valid: ${NSFW_CATEGORY_KEYS.join(", ")}.`,
      timeMs: Date.now() - startedAt,
      meta: { path: pathLabel, time_ms: Date.now() - startedAt },
    };
  }

  // ---- tahap 0c: tools natif (alightmotion/tempmail/playstore) ----
  if (endpoint.toolOp) {
    try {
      const data = await runTool(endpoint.toolOp, values);
      const t = Date.now() - startedAt;
      return { kind: "success", provider: "primary", data, timeMs: t, meta: { path: pathLabel, upstream_status: 200, time_ms: t } };
    } catch (err) {
      const t = Date.now() - startedAt;
      if (err instanceof ToolInputError) {
        return { kind: "error", provider: "primary", status: 400, code: "VALIDATION_ERROR", message: err.message, timeMs: t, meta: { path: pathLabel, time_ms: t } };
      }
      return { kind: "error", provider: "primary", status: 502, code: "PROVIDER_ERROR", message: err instanceof Error ? err.message : "Sumber tools sedang tidak dapat dijangkau.", timeMs: t, meta: { path: pathLabel, time_ms: t } };
    }
  }

  // ---- tahap 0a: provider natif MangaDex ----
  if (endpoint.mangadexOp) {
    try {
      const data = await runMangadex(endpoint.mangadexOp, values);
      const t = Date.now() - startedAt;
      return { kind: "success", provider: "primary", data, timeMs: t, meta: { path: pathLabel, upstream_status: 200, time_ms: t } };
    } catch (err) {
      const t = Date.now() - startedAt;
      if (err instanceof MangadexInputError) {
        return { kind: "error", provider: "primary", status: 400, code: "VALIDATION_ERROR", message: err.message, timeMs: t, meta: { path: pathLabel, time_ms: t } };
      }
      return { kind: "error", provider: "primary", status: 502, code: "PROVIDER_ERROR", message: err instanceof Error ? err.message : "MangaDex sedang tidak bisa dijangkau. Coba beberapa saat lagi.", timeMs: t, meta: { path: pathLabel, time_ms: t } };
    }
  }

  // ---- tahap 0b: scrape mandiri video 18+ (sfm) ----
  if (endpoint.sfmScrape) {
    const vid = await fetchSfmRandom();
    const elapsed = Date.now() - startedAt;
    if (vid) {
      return {
        kind: "success", provider: "scrapr", data: vid,
        timeMs: elapsed,
        meta: { path: pathLabel, upstream_status: 200, time_ms: elapsed },
      };
    }
    return {
      kind: "error", provider: "primary", status: 502, code: "PROVIDER_ERROR",
      message: "Sumber video sedang tidak bisa diakses atau tidak mengembalikan hasil. Coba lagi beberapa saat.",
      timeMs: elapsed,
      meta: { path: pathLabel, time_ms: elapsed },
    };
  }

  // ---- kandidat primary (dilewati bila Sanka jadi satu-satunya sumber) ----
  const primaryCandidates: EndpointDefinition[] = [];
  if (!sankaFirst) {
    primaryCandidates.push(endpoint);
    for (const alt of PRIMARY_FALLBACK_PATHS[endpoint.upstreamPath] ?? []) {
      const altEp = ENDPOINTS.find((e) => e.upstreamPath === alt);
      if (altEp) primaryCandidates.push(altEp);
    }
  }

  let lastOutcome: ProviderOutcome | null = endpoint.sankaOnly && !sankaReady ? {
    kind: "error", provider: "sanka", status: 503, code: "PROVIDER_UNAVAILABLE",
    message: "Sumber endpoint ini belum dikonfigurasi.", timeMs: Date.now() - startedAt,
    meta: { path: pathLabel, time_ms: Date.now() - startedAt },
  } : null;
  let lastServerFailure = Boolean(lastOutcome);

  // ---- tahap 1: primary (+ jalur alternatifnya) ----
  for (const [index, cand] of primaryCandidates.entries()) {
    if (cand !== endpoint && cand.upstreamPath !== endpoint.upstreamPath) {
      // fallback path menerima format parameter sama; kirim apa adanya
    }
    // Reserve time for an independent local extractor, even when upstreams time out.
    const remaining = primaryDeadline - Date.now();
    if (scrapeReady && remaining <= 0) {
      lastServerFailure = true;
      lastOutcome ??= { kind: "error", provider: "primary", status: 504, code: "UPSTREAM_TIMEOUT", message: "Sumber utama melewati batas waktu.", timeMs: Date.now() - startedAt, meta: { path: pathLabel } };
      break;
    }
    const timeoutMs = scrapeReady ? Math.max(1, Math.min(cand.timeoutMs, Math.floor(remaining / (primaryCandidates.length - index)))) : cand.timeoutMs;
    const t = await callUpstream({ ...cand, timeoutMs }, values, { method });
    if (t.bytes) {
      if (t.ok && t.bytes.byteLength > 0 && MEDIA_TYPE.test(t.contentType)) {
        return {
          kind: "success", provider: "primary", data: null, timeMs: t.timeMs,
          binary: { bytes: t.bytes, contentType: t.contentType },
          meta: { path: pathLabel, provider: "primary", upstream_status: t.status, time_ms: t.timeMs },
        };
      }
      lastOutcome = {
        kind: "error", provider: "primary", status: 502, code: "UPSTREAM_ERROR",
        message: "Layanan sumber gagal memproses request.", timeMs: t.timeMs,
        meta: { path: pathLabel, provider: "primary", upstream_status: t.status, time_ms: t.timeMs },
      };
      lastServerFailure ||= recoverable(t, lastOutcome);
      continue;
    }
    const o = normalizePrimaryJson(t.text, t.status, t.ok, t.timeMs, pathLabel, cand === endpoint);
    if (o.kind === "success") return o;
    lastOutcome = o;
    if (o.status === 400 || o.status === 422) { if (!lastServerFailure) return o; continue; }
    lastServerFailure ||= recoverable(t, o);
    // Source auth/rate limits and invalid responses may recover on an independent source.
  }

  // ---- tahap 2: sanka (fallback otomatis / sumber utama endpoint baru) ----
  if (sankaReady) {
    const timeoutMs = scrapeReady && !explicitSanka ? Math.max(1, Math.min(endpoint.timeoutMs, 10000, scrapeDeadline - Date.now() - 16000)) : endpoint.timeoutMs;
    const t = await callSanka(endpoint, values, timeoutMs, UPSTREAM_MAX_BYTES);
    if (t.bytes) {
      if (t.ok && t.bytes.byteLength > 0 && MEDIA_TYPE.test(t.contentType)) {
        return {
          kind: "success", provider: "sanka", data: null, timeMs: t.timeMs,
          binary: { bytes: t.bytes, contentType: t.contentType },
          meta: { path: pathLabel, provider: "sanka", upstream_status: t.status, time_ms: t.timeMs },
        };
      }
      lastOutcome = {
        kind: "error", provider: "sanka", status: 502, code: "PROVIDER_ERROR",
        message: "Provider gagal memproses request.", timeMs: t.timeMs,
        meta: { path: pathLabel, provider: "sanka", upstream_status: t.status, time_ms: t.timeMs },
      };
      lastServerFailure ||= recoverable(t, lastOutcome);
    } else if (t.text !== null) {
      const o = normalizeSankaJson(t.text, t.status, t.timeMs, pathLabel);
      if (o.kind === "success") {
        if (endpoint.category === "ai" && typeof o.data === "string") {
          o.data = scrubAiText(o.data);
        }
        return o;
      }
      lastOutcome = o;
      if (o.status === 400 || o.status === 422) { if (!lastServerFailure) return o; }
      lastServerFailure ||= recoverable(t, o);
    } else {
      lastOutcome = {
        kind: "error", provider: "sanka", status: t.status || 504, code: "PROVIDER_ERROR",
        message: "Provider tidak dapat dihubungi.", timeMs: t.timeMs,
        meta: { path: pathLabel, provider: "sanka", upstream_status: t.status, time_ms: t.timeMs },
      };
      lastServerFailure = true;
    }
  }

  // ---- tahap 3: scrapr (scraper mandiri) — hanya untuk kegagalan sisi server ----
  // Tidak dijalankan bila pengguna memilih sanka secara eksplisit.
  const canScrape = !explicitSanka && scrapeReady && lastServerFailure && Date.now() < scrapeDeadline;
  if (canScrape) {
    const scraped = await scrapeFallback(endpoint.upstreamPath, values, scrapeDeadline);
    if (scraped && scraped.ok) {
      return {
        kind: "success", provider: "scrapr", data: scraped.data, timeMs: Date.now() - startedAt,
        meta: { path: pathLabel, fallback: "scrapr:" + scraped.provider, provider: "scrapr", time_ms: Date.now() - startedAt },
      };
    }
  }

  // ---- tahap 4: fallback gambar acak natif (cataas / nekos.best) ----
  // Hanya untuk endpoint bertanda, dan hanya bila kegagalan sisi server (5xx).
  if (endpoint.randImgFallback && lastServerFailure) {
    try {
      const img = endpoint.randImgFallback === "cats" ? await randomCatImage() : await randomNekoImage();
      const t = Date.now() - startedAt;
      return {
        kind: "success", provider: "scrapr", data: null,
        binary: { bytes: img.bytes, contentType: img.contentType },
        timeMs: t, meta: { path: pathLabel, upstream_status: 200, time_ms: t },
      };
    } catch {
      // sumber natif juga gagal — lanjut ke kegagalan asli
    }
  }

  if (lastOutcome) return lastOutcome;

  // Tidak ada kandidat sama sekali (mis. sanka diminta tapi tidak terpasang).
  return {
    kind: "error", provider: endpoint.sankaOnly ? "sanka" : "primary", status: 503,
    code: "PROVIDER_UNAVAILABLE",
    message: endpoint.sankaOnly
      ? "Sumber provider untuk endpoint ini belum dikonfigurasi."
      : "Tidak ada sumber yang tersedia untuk endpoint ini.",
    timeMs: Date.now() - startedAt,
    meta: { path: pathLabel, time_ms: Date.now() - startedAt },
  };
}

/** Normalisasi response JSON upstream primary (perilaku lama, dipertahankan). */
function normalizePrimaryJson(
  text: string | null,
  httpStatus: number,
  transportOk: boolean,
  timeMs: number,
  pathLabel: string,
  isMainEndpoint: boolean,
): ProviderOutcome {
  const meta: Record<string, unknown> = { path: pathLabel, provider: "primary", upstream_status: httpStatus, time_ms: timeMs };
  let body: unknown = null;
  let parseFailed = false;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    parseFailed = true;
  }
  const upstreamBody = body as { status?: boolean; success?: boolean; error?: string; code?: number | string } | null;

  if (!transportOk || parseFailed || body === null || (upstreamBody && (upstreamBody.status === false || upstreamBody.success === false))) {
    const upstreamMessage =
      parseFailed && transportOk ? "Response sumber tidak valid" : upstreamBody?.error ?? "Layanan sumber gagal memproses request.";
    const status = httpStatus >= 400 ? httpStatus : 502;
    const code = upstreamBody?.code ? `UPSTREAM_${upstreamBody.code}` : "UPSTREAM_ERROR";
    return { kind: "error", provider: "primary", status, code, message: upstreamMessage, timeMs, meta };
  }

  const data =
    upstreamBody && typeof upstreamBody === "object" && "data" in (upstreamBody as Record<string, unknown>)
      ? (upstreamBody as Record<string, unknown>).data
      : body;
  if (data === null || data === undefined) return {
    kind: "error", provider: "primary", status: 502, code: "UPSTREAM_ERROR",
    message: "Sumber tidak mengembalikan data.", timeMs, meta,
  };
  void isMainEndpoint;
  return {
    kind: "success", provider: "primary", data, timeMs,
    meta: { ...meta, size_bytes: text ? text.length : undefined },
  };
}
