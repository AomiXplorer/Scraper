import vm from "node:vm";
import { AsyncLocalStorage } from "node:async_hooks";
import { URL as NodeURL, URLSearchParams as NodeURLSearchParams, fileURLToPath, pathToFileURL } from "node:url";
import { toRunnableSource } from "./source";
import { adaptClientModule, type ModuleIdentity } from "./client-adapter";
import * as cheerioNamespace from "cheerio";
import axiosNamespace from "axios";
import { createGuardedFetch } from "@/lib/net/guard";
import type { ScraperContext, ScraperModule } from "@/lib/scraper/types";

export { toRunnableSource } from "./source";

export function normalizeModuleShape(value: unknown, label: string): ScraperModule {
  const record = value as Record<string, unknown> | null;
  const candidate =
    record && typeof record === "object" && "default" in record && record.default
      ? (record.default as Record<string, unknown>)
      : record;

  if (!candidate || typeof candidate !== "object") {
    throw new Error(`${label}: the module did not return an object`);
  }

  const meta = candidate.meta as ScraperModule["meta"];
  const endpoints = candidate.endpoints as ScraperModule["endpoints"];
  const handlers = candidate.handlers as ScraperModule["handlers"];

  if (!meta || typeof meta !== "object") throw new Error(`${label}: missing "meta" export`);
  if (!meta.slug || !meta.version || !meta.name) {
    throw new Error(`${label}: meta needs name, slug and version`);
  }
  if (!Array.isArray(endpoints) || endpoints.length === 0) {
    throw new Error(`${label}: missing "endpoints" array`);
  }
  if (!handlers || typeof handlers !== "object") throw new Error(`${label}: missing "handlers" export`);

  for (const endpoint of endpoints) {
    if (!endpoint.id || !endpoint.path) throw new Error(`${label}: every endpoint needs id and path`);
    if (typeof handlers[endpoint.id] !== "function") {
      throw new Error(`${label}: endpoint "${endpoint.id}" has no handler`);
    }
  }

  return { meta, endpoints, handlers, format: "platform" };
}

export interface RunModuleOptions {
  source: string;
  label: string;
  timeoutMs?: number;
  identity?: ModuleIdentity;
}

export async function loadModuleFromSource(options: RunModuleOptions): Promise<ScraperModule> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const controller = new AbortController();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const invocation = new AsyncLocalStorage<ScraperContext>();
  const loadFetch = createGuardedFetch(controller.signal);
  const fetchImpl: ScraperContext["fetch"] = (input, init) => (invocation.getStore()?.fetch ?? loadFetch)(input, init);
  const safeAxios = axiosNamespace.create({
    adapter: async (config) => {
      const response = await fetchImpl(axiosNamespace.getUri(config), {
        method: config.method?.toUpperCase(),
        headers: config.headers.toJSON() as Record<string, string>,
        body: config.data,
        signal: config.signal as AbortSignal | undefined,
      });
      const result = {
        data: config.responseType === "arraybuffer" ? await response.arrayBuffer() : await response.text(),
        status: response.status, statusText: response.statusText,
        headers: Object.fromEntries(response.headers.entries()), config,
      };
      if (config.validateStatus && !config.validateStatus(response.status)) {
        throw new axiosNamespace.AxiosError(`Request failed with status code ${response.status}`, "ERR_BAD_RESPONSE", config, undefined, result);
      }
      return result;
    },
  });

  const sandbox: Record<string, unknown> = {
    fetch: fetchImpl,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    AbortController,
    AbortSignal,
    Headers,
    Request,
    Response,
    Buffer,
    btoa: (input: string) => Buffer.from(input, "binary").toString("base64"),
    atob: (input: string) => Buffer.from(input, "base64").toString("binary"),
    console: {
      log: (...args: unknown[]) => console.log(`[${options.label}]`, ...args),
      warn: (...args: unknown[]) => console.warn(`[${options.label}]`, ...args),
      error: (...args: unknown[]) => console.error(`[${options.label}]`, ...args),
      info: (...args: unknown[]) => console.info(`[${options.label}]`, ...args),
    },
    setTimeout: (fn: (...args: unknown[]) => void, ms?: number, ...args: unknown[]) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        fn(...args);
      }, Math.min(Number(ms) || 0, 10_000));
      timers.add(timer);
      return timer;
    },
    clearTimeout: (timer: ReturnType<typeof setTimeout>) => {
      timers.delete(timer);
      clearTimeout(timer);
    },
    __import: (mod: string) => {
      if (mod === "cheerio") return { ...cheerioNamespace, default: cheerioNamespace };
      if (mod === "axios") return { ...safeAxios, default: safeAxios, AxiosError: axiosNamespace.AxiosError, isAxiosError: axiosNamespace.isAxiosError };
      if (mod === "node:url" || mod === "url") {
        const namespace = { URL: NodeURL, URLSearchParams: NodeURLSearchParams, fileURLToPath, pathToFileURL };
        return { ...namespace, default: namespace };
      }
      if (mod === "node:buffer" || mod === "buffer") return { Buffer, default: { Buffer } };
      throw new Error(`Import "${mod}" is not permitted`);
    },
  };

  const context = vm.createContext(sandbox, {
    codeGeneration: { strings: false, wasm: false },
    name: options.label,
  });

  let evaluation: unknown;
  try {
    evaluation = vm.runInContext(toRunnableSource(options.source), context, {
      timeout: 5_000,
      filename: `${options.label}.mjs`,
    });
  } catch (error) {
    controller.abort();
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    throw new Error(`${options.label}: ${(error as Error).message}`);
  }

  const hardStop = new Promise<never>((_resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`${options.label}: module load timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    timers.add(timer);
  });

  try {
    const value = await Promise.race([evaluation as Promise<unknown>, hardStop]);
    const record = value as Record<string, unknown>;
    const candidate = record.default && typeof record.default === "object" ? record.default as Record<string, unknown> : record;
    const explicit = candidate.meta !== undefined || candidate.endpoints !== undefined || candidate.handlers !== undefined;
    const module = explicit ? normalizeModuleShape(value, options.label) : adaptClientModule(value, options.label, options.identity);
    const identity = Object.fromEntries(Object.entries(options.identity ?? {}).filter(([, item]) => item !== undefined));
    return {
      ...module, meta: { ...module.meta, ...identity },
      handlers: Object.fromEntries(Object.entries(module.handlers).map(([id, handler]) => [id, (ctx: ScraperContext, input: Record<string, string>) => invocation.run(ctx, () => handler(ctx, input))])),
    };
  } finally {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  }
}

export function createContext(options: {
  signal: AbortSignal;
  label: string;
}): ScraperContext {
  const fetchImpl = createGuardedFetch(options.signal);
  return {
    fetch: fetchImpl,
    signal: options.signal,
    log: (...args: unknown[]) => console.log(`[${options.label}]`, ...args),
    json: async (input, init) => {
      const response = await fetchImpl(input, init);
      if (!response.ok) throw new Error(`Upstream responded ${response.status}`);
      return response.json();
    },
    text: async (input, init) => {
      const response = await fetchImpl(input, init);
      if (!response.ok) throw new Error(`Upstream responded ${response.status}`);
      return response.text();
    },
  };
}
