export type ParamLocation = "query" | "path";

export interface ParamSpec {
  name: string;
  in: ParamLocation;
  required?: boolean;
  type?: "string" | "number" | "boolean";
  description: string;
  example?: string;
  default?: string;
  maxLength?: number;
}

export interface EndpointSpec {
  id: string;
  title: string;
  description: string;
  method: "GET";
  path: string;
  params?: ParamSpec[];
  cacheSeconds?: number;
  sample?: unknown;
}

export interface ScraperMeta {
  name: string;
  slug: string;
  version: string;
  description: string;
  source?: string;
  author?: string;
  tags?: string[];
}

export interface ScraperContext {
  fetch: (input: string | URL, init?: RequestInit) => Promise<Response>;
  signal: AbortSignal;
  log: (...args: unknown[]) => void;
  json: (input: string | URL, init?: RequestInit) => Promise<unknown>;
  text: (input: string | URL, init?: RequestInit) => Promise<string>;
}

export type HandlerInput = Record<string, string>;

export interface ScraperModule {
  format?: "platform" | "node-client";
  meta: ScraperMeta;
  endpoints: EndpointSpec[];
  handlers: Record<string, (ctx: ScraperContext, input: HandlerInput) => Promise<unknown>>;
}

export interface RegisteredScraper {
  id?: string;
  slug: string;
  version: string;
  meta: ScraperMeta;
  endpoints: EndpointSpec[];
  active: boolean;
  origin: "repo" | "database";
  updatedAt?: string;
}

export interface LoadedScraper extends RegisteredScraper {
  module: ScraperModule;
}
