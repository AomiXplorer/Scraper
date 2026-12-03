import { createContext } from "@/lib/scraper/sandbox";
import { ApiError, isAbortError } from "@/lib/scraper/errors";
import type { EndpointSpec, LoadedScraper, ScraperContext } from "@/lib/scraper/types";

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT = Number(process.env.SCRAPER_TIMEOUT_MS ?? 9000);
const MAX_CACHE_SECONDS = 3600;

interface CacheEntry {
  expiresAt: number;
  data: unknown;
}

const cache = new Map<string, CacheEntry>();

export interface MatchResult {
  endpoint: EndpointSpec;
  pathParams: Record<string, string>;
}

export function matchEndpoint(scraper: LoadedScraper, segments: string[]): MatchResult | null {
  const requested = segments.filter(Boolean);

  for (const endpoint of scraper.endpoints) {
    const parts = endpoint.path.split("/").filter(Boolean);
    if (parts.length !== requested.length) continue;

    const pathParams: Record<string, string> = {};
    let matched = true;

    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index];
      const value = requested[index];
      if (part.startsWith(":")) {
        if (!value) {
          matched = false;
          break;
        }
        pathParams[part.slice(1)] = decodeURIComponent(value);
      } else if (part.toLowerCase() !== value.toLowerCase()) {
        matched = false;
        break;
      }
    }

    if (matched) return { endpoint, pathParams };
  }

  return null;
}

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;

function sanitize(value: string, maxLength: number, label: string): string {
  const clean = value.replace(CONTROL_CHARS, "").trim();
  if (clean.length > maxLength) {
    throw new ApiError("VALIDATION_ERROR", `"${label}" is longer than ${maxLength} characters`);
  }
  return clean;
}

export function buildInput(endpoint: EndpointSpec, pathParams: Record<string, string>, search: URLSearchParams): Record<string, string> {
  const input: Record<string, string> = {};

  for (const param of endpoint.params ?? []) {
    const maxLength = param.maxLength ?? 512;

    if (param.in === "path") {
      const raw = pathParams[param.name];
      if (raw === undefined || raw === "") {
        if (param.required !== false) {
          throw new ApiError("VALIDATION_ERROR", `Path parameter "${param.name}" is required`);
        }
        continue;
      }
      const value = sanitize(raw, maxLength, param.name);
      if (param.type === "number" && !/^-?\d{1,10}$/.test(value)) {
        throw new ApiError("VALIDATION_ERROR", `Path parameter "${param.name}" must be a number`, {
          hint: "Numeric ids only, up to 10 digits.",
        });
      }
      if (param.type !== "number" && !/^[\w.:-]{1,128}$/.test(value)) {
        throw new ApiError("VALIDATION_ERROR", `Path parameter "${param.name}" has characters that are not allowed`, {
          hint: "Letters, numbers, dash, underscore, dot and colon only.",
        });
      }
      input[param.name] = value;
      continue;
    }

    const raw = search.get(param.name);
    if (raw === null || raw === "") {
      if (param.required) {
        throw new ApiError("VALIDATION_ERROR", `Query parameter "${param.name}" is required`, {
          hint: `Example: ?${param.name}=${param.example ?? "value"}`,
        });
      }
      if (param.default !== undefined) input[param.name] = param.default;
      continue;
    }

    const value = sanitize(raw, maxLength, param.name);
    if (param.type === "number" && !/^-?\d{1,10}$/.test(value)) {
      throw new ApiError("VALIDATION_ERROR", `Query parameter "${param.name}" must be a whole number`);
    }
    input[param.name] = value;
  }

  return input;
}

function cacheKeyFor(scraper: LoadedScraper, endpoint: EndpointSpec, input: Record<string, string>): string {
  const sorted = Object.keys(input)
    .sort()
    .map((key) => `${key}=${input[key]}`)
    .join("&");
  return `${scraper.slug}/${scraper.version}/${endpoint.id}?${sorted}`;
}

function classifyError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const message = error instanceof Error ? error.message : String(error);
  if (isAbortError(error) || /timed out|timeout/i.test(message)) {
    return new ApiError("SOURCE_TIMEOUT", "The upstream source did not answer in time", {
      hint: "Retry once, or lower the amount of data requested.",
    });
  }
  if (/responded \d{3}|did not resolve|not allowed|larger than|fetch failed|ENOTFOUND|ECONN/i.test(message)) {
    return new ApiError("SOURCE_ERROR", message.slice(0, 240), {
      hint: "The upstream source refused or failed the request. This is not a bug in your parameters.",
    });
  }
  return new ApiError("SCRAPER_ERROR", message.slice(0, 240), {
    hint: "The scraper handler threw. Check the source selector or the endpoint parameters.",
  });
}

export interface RunResult {
  data: unknown;
  cached: boolean;
  tookMs: number;
}

export async function runEndpoint(
  scraper: LoadedScraper,
  endpoint: EndpointSpec,
  input: Record<string, string>
): Promise<RunResult> {
  const key = cacheKeyFor(scraper, endpoint, input);
  const ttl = Math.min(Math.max(endpoint.cacheSeconds ?? 60, 0), MAX_CACHE_SECONDS);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return { data: hit.data, cached: true, tookMs: 0 };
  }

  const handler = scraper.module.handlers[endpoint.id];
  if (typeof handler !== "function") {
    throw new ApiError("SCRAPER_ERROR", `Endpoint "${endpoint.id}" has no handler`);
  }

  const controller = new AbortController();
  const started = Date.now();
  const timeoutMs = DEFAULT_TIMEOUT;

  const context: ScraperContext = createContext({
    signal: controller.signal,
    label: `${scraper.slug}/${scraper.version}/${endpoint.id}`,
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ApiError("SOURCE_TIMEOUT", `The scraper did not finish within ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    const data = await Promise.race([handler(context, input), deadline]);
    const size = JSON.stringify(data ?? null).length;
    if (size > MAX_RESPONSE_BYTES) {
      throw new ApiError("SCRAPER_ERROR", "The scraper returned more than 2 MB of JSON", {
        hint: "Request a smaller page or fewer fields.",
      });
    }
    if (ttl > 0) cache.set(key, { expiresAt: Date.now() + ttl * 1000, data });
    return { data, cached: false, tookMs: Date.now() - started };
  } catch (error) {
    throw classifyError(error);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function clearRunCache(): void {
  cache.clear();
}

export function cacheStats(): { entries: number } {
  return { entries: cache.size };
}
