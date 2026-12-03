import vm from "node:vm";
import * as cheerioNamespace from "cheerio";
import axiosNamespace from "axios";
import { createGuardedFetch } from "@/lib/net/guard";
import type { ScraperContext, ScraperModule } from "@/lib/scraper/types";

const ALLOWED_MODULES = new Set(["cheerio", "axios"]);

function collapseNamedImports(source: string): string {
  return source.replace(
    /import\s*\{([\s\S]*?)\}\s*from\s*(['"])([^'"]+)\2/g,
    (_full, names: string, quote: string, mod: string) =>
      `import {${names.replace(/\s+/g, " ").trim()}} from ${quote}${mod}${quote}`
  );
}

function importStatement(clause: string, mod: string): string {
  if (!ALLOWED_MODULES.has(mod)) {
    throw new Error(`Import "${mod}" is not permitted. Allowed: ${[...ALLOWED_MODULES].join(", ")}`);
  }
  const target = `__import(${JSON.stringify(mod)})`;
  const parts: string[] = [];
  let rest = clause.trim();

  const namespace = rest.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
  if (namespace) return `const ${namespace[1]} = ${target};`;

  const named = rest.match(/^\{([\s\S]*)\}$/);
  if (named) {
    const bindings = named[1]
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const [from, to] = entry.split(/\s+as\s+/);
        return to ? `${from.trim()}: ${to.trim()}` : from.trim();
      })
      .join(", ");
    return `const { ${bindings} } = ${target};`;
  }

  const mixed = rest.match(/^([A-Za-z_$][\w$]*)\s*,\s*(\{[\s\S]*\}|\*\s+as\s+[A-Za-z_$][\w$]*)$/);
  if (mixed) {
    parts.push(importStatement(mixed[1], mod));
    parts.push(importStatement(mixed[2], mod));
    return parts.join(" ");
  }

  const identifier = rest.match(/^([A-Za-z_$][\w$]*)$/);
  if (identifier) return `const ${identifier[1]} = ${target};`;

  throw new Error(`Unsupported import syntax: import ${clause}`);
}

export function toRunnableSource(raw: string): string {
  const source = collapseNamedImports(raw.replace(/^\uFEFF/, ""));
  const preamble: string[] = [];
  const aliases: string[] = [];

  let code = source.replace(
    /^[ \t]*import\s+([\s\S]*?)\s+from\s*(['"])([^'"]+)\2[ \t]*;?/gm,
    (_full, clause: string, _quote: string, mod: string) => importStatement(clause, mod)
  );

  code = code.replace(/^[ \t]*import\s*(['"])([^'"]+)\1[ \t]*;?/gm, (_full, _q, mod: string) => {
    if (!ALLOWED_MODULES.has(mod)) throw new Error(`Import "${mod}" is not permitted`);
    return "";
  });

  code = code.replace(/^[ \t]*export\s+default\s+/gm, "const __default = ");
  code = code.replace(
    /^[ \t]*export\s+(const|let|var|function|async\s+function|class)\s+([A-Za-z_$][\w$]*)/gm,
    (_full, kind: string, name: string) => `${kind} ${name}`
  );
  code = code.replace(/^[ \t]*export\s*\{([^}]*)\}[ \t]*;?/gm, (_full, names: string) => {
    for (const entry of names.split(",").map((item) => item.trim()).filter(Boolean)) {
      const [from, to] = entry.split(/\s+as\s+/);
      if (to) aliases.push(`const ${to.trim()} = ${from.trim()};`);
    }
    return "";
  });

  if (/^[ \t]*export\s+\*/m.test(code) || /^[ \t]*export\s+/m.test(code)) {
    throw new Error("Unsupported export syntax. Use export const, export function or export default.");
  }

  const body = [preamble.join("\n"), code, aliases.join("\n")].filter(Boolean).join("\n");

  return `(async () => {
"use strict";
${body}
return {
  meta: typeof meta === "undefined" ? undefined : meta,
  endpoints: typeof endpoints === "undefined" ? undefined : endpoints,
  handlers: typeof handlers === "undefined" ? undefined : handlers,
  default: typeof __default === "undefined" ? undefined : __default
};
})()`;
}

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

  return { meta, endpoints, handlers };
}

export interface RunModuleOptions {
  source: string;
  label: string;
  timeoutMs?: number;
}

export async function loadModuleFromSource(options: RunModuleOptions): Promise<ScraperModule> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const controller = new AbortController();
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const sandbox: Record<string, unknown> = {
    fetch: createGuardedFetch(controller.signal),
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
      const namespace = mod === "cheerio" ? cheerioNamespace : axiosNamespace;
      return { ...(namespace as Record<string, unknown>), default: namespace };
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
    return normalizeModuleShape(value, options.label);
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
