import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { Readable } from "node:stream";
import { createRequire } from "node:module";
import type { AxiosAdapter, AxiosResponse } from "axios";
// Scrapr is CommonJS: patch its actual Axios instance, not the separate ESM export.
const axios = createRequire(import.meta.url)("axios") as typeof import("axios").default;
const { AxiosError } = axios;
import { restFetch } from "@/lib/rest-api/network";

// The library uses Axios, not fetch. Scope its adapter per async request so a timed-out
// scraper cannot keep making requests, follow private redirects or affect other callers.
const context = new AsyncLocalStorage<AbortSignal>();
const adapter = axios.defaults.adapter;
const guardedAdapter: AxiosAdapter = async config => {
  const parent = context.getStore();
  if (!parent) return axios.getAdapter(adapter)(config);
  const signal = AbortSignal.any([parent, ...(config.signal ? [config.signal as AbortSignal] : []), ...(config.timeout && config.timeout > 0 ? [AbortSignal.timeout(config.timeout)] : [])]);
  signal.throwIfAborted();
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(config.headers.toJSON())) if (value !== undefined && value !== null) headers[key] = String(value);
  const method = (config.method || "GET").toUpperCase();
  const response = await restFetch(axios.getUri(config), {
    method, headers, signal, redirect: config.maxRedirects === 0 ? "manual" : "follow",
    ...(method !== "GET" && method !== "HEAD" && config.data !== undefined ? { body: config.data } : {}),
  }, { stream: config.responseType === "stream" });
  const responseHeaders: Record<string, string | string[]> = Object.fromEntries(response.headers);
  const cookies = response.headers.getSetCookie?.();
  if (cookies?.length) responseHeaders["set-cookie"] = cookies;
  const result: AxiosResponse = {
    data: config.responseType === "stream" ? (response.body ? Readable.fromWeb(response.body as import("node:stream/web").ReadableStream, { signal }) : Readable.from([])) : config.responseType === "arraybuffer" ? Buffer.from(await response.arrayBuffer()) : await response.text(),
    status: response.status, statusText: response.statusText,
    headers: responseHeaders, config,
    request: { res: { responseUrl: response.url }, responseURL: response.url },
  };
  if (!config.validateStatus || config.validateStatus(result.status)) return result;
  throw new AxiosError(`Request failed with status code ${result.status}`, result.status >= 500 ? "ERR_BAD_RESPONSE" : "ERR_BAD_REQUEST", config, result.request, result);
};
axios.defaults.adapter = guardedAdapter;

export function withScraperTransport<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  return context.run(signal, work);
}
