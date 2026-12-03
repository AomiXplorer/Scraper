import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createGuardedFetch } from "@/lib/net/guard";

const requests = new AsyncLocalStorage<AbortSignal>();
export function withRestRequest<T>(signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  return requests.run(signal, work);
}
export async function restFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const signal = requests.getStore() ?? AbortSignal.timeout(55_000);
  const fetch = createGuardedFetch(signal, { timeoutMs: 55_000, maxBytes: 6 * 1024 * 1024 });
  return fetch(input instanceof Request ? input.url : input, init);
}
