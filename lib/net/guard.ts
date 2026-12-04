import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata",
  "instance-data",
]);

const MAX_BYTES = 6 * 1024 * 1024;
const MAX_REDIRECTS = 3;

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const value = ip.toLowerCase();
  if (value === "::" || value === "::1") return true;
  if (value.startsWith("fe80") || value.startsWith("fc") || value.startsWith("fd")) return true;
  if (value.startsWith("::ffff:")) {
    const mapped = value.slice(7);
    return isPrivateIPv4(mapped);
  }
  return false;
}

export async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) throw new Error("Empty host");
  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith(".localhost") || host.endsWith(".internal")) {
    throw new Error(`Host ${host} is not allowed`);
  }

  if (net.isIP(host)) {
    const blocked = net.isIPv4(host) ? isPrivateIPv4(host) : isPrivateIPv6(host);
    if (blocked) throw new Error(`Address ${host} is not routable`);
    return;
  }

  let records: { address: string }[];
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error(`Host ${host} did not resolve`);
  }
  if (!records.length) throw new Error(`Host ${host} did not resolve`);
  for (const record of records) {
    const blocked = net.isIPv4(record.address)
      ? isPrivateIPv4(record.address)
      : isPrivateIPv6(record.address);
    if (blocked) throw new Error(`Host ${host} resolves to a private address`);
  }
}

async function readLimited(response: Response, maxBytes = MAX_BYTES): Promise<ArrayBuffer> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > maxBytes) { await response.body?.cancel(); throw new Error(`Response is larger than ${maxBytes} bytes`); }
  if (!response.body) return new ArrayBuffer(0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new Error(`Response is larger than ${maxBytes} bytes`); }
      chunks.push(next.value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result.buffer;
}

export function createGuardedFetch(parentSignal: AbortSignal, limits: { timeoutMs?: number; maxBytes?: number; stream?: boolean } = {}) {
  return async function guardedFetch(input: string | URL, init?: RequestInit): Promise<Response> {
    let url = new URL(typeof input === "string" ? input : input.toString());
    let request = init ?? {};

    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error(`Protocol ${url.protocol} is not allowed`);
      }
      if (url.username || url.password) throw new Error("Credentials in the URL are not allowed");
      await assertPublicHost(url.hostname);

      const signal = AbortSignal.any([parentSignal, AbortSignal.timeout(limits.timeoutMs ?? 12_000), ...(request.signal ? [request.signal] : [])]);
      const response = await fetch(url, {
        ...request,
        redirect: "manual",
        signal,
        headers: {
          "user-agent": "ScraperAznime/1.0 (+https://vierraapi.my.id)",
          accept: "*/*",
          ...(request.headers as Record<string, string> | undefined),
        },
      });

      if (response.status >= 300 && response.status < 400 && request.redirect !== "manual") {
        const location = response.headers.get("location");
        if (location) {
          await response.body?.cancel();
          url = new URL(location, url);
          request = { ...request, method: "GET", body: undefined };
          continue;
        }
      }

      const cap = limits.maxBytes ?? MAX_BYTES;
      if (Number(response.headers.get("content-length") ?? "0") > cap) {
        await response.body?.cancel(); throw new Error(`Response is larger than ${cap} bytes`);
      }
      let size = 0;
      const body = limits.stream
        ? response.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, controller) {
              size += chunk.byteLength;
              if (size > cap) throw new Error(`Response is larger than ${cap} bytes`);
              controller.enqueue(chunk);
            },
          })) ?? null
        : await readLimited(response, cap);
      const result = new Response([204, 205, 304].includes(response.status) ? null : body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
      // Clients commonly inspect response.url after redirects, as native fetch allows.
      Object.defineProperties(result, {
        url: { value: response.url || url.href },
        redirected: { value: hop > 0 },
      });
      return result;
    }

    throw new Error("Too many redirects");
  };
}
