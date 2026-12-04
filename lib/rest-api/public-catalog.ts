import "server-only";
import { hasScraperFallback } from "./scraper-support";
import { CATEGORIES, ENDPOINTS } from "./catalog";
import type { EndpointDefinition, EndpointParam } from "./types";
import { accessMap, type EndpointAccessInfo } from "@/lib/accounts/access";
import { DEFAULT_LIMITED_DAILY_CAP, type EndpointAccess } from "@/lib/accounts/types";

export interface PublicRestEndpoint {
  id: string; name: string; description: string; category: string;
  path: string; method: string; params: EndpointParam[]; tags: string[]; configured: boolean;
  /** Access rule enforced by the central middleware. */
  access: EndpointAccess;
  /** false = endpoint disabled by an admin (callers get 503). */
  enabled: boolean;
  /** Per-user daily cap for access = limited. */
  daily_limit: number | null;
}

export function publicPath(endpoint: EndpointDefinition): string {
  return `/api/v1${endpoint.upstreamPath.replace(/^\/api/, "")}`;
}

export function publicEndpoint(
  endpoint: EndpointDefinition,
  access: {
    access: EndpointAccess;
    enabled: boolean;
    daily_limit: number | null;
    description?: string | null;
    doc_category?: string | null;
  } = {
    access: "free",
    enabled: true,
    daily_limit: DEFAULT_LIMITED_DAILY_CAP,
  }
): PublicRestEndpoint {
  return {
    id: endpoint.id,
    name: endpoint.name,
    description: access.description?.trim() || endpoint.description,
    category: access.doc_category && CATEGORIES.some((item) => item.key === access.doc_category) ? access.doc_category : endpoint.category,
    path: publicPath(endpoint),
    method: endpoint.method,
    params: endpoint.params.map((param) => ({ ...param, example: param.name === "email" ? "pengguna@example.com" : param.example })),
    tags: endpoint.tags,
    configured: endpoint.kryzenModel ? Boolean(process.env.KRYZEN_API_KEY?.trim()) : !endpoint.sankaOnly || Boolean(process.env.SANKA_API_KEY) || hasScraperFallback(endpoint.upstreamPath),
    access: access.access,
    enabled: access.enabled,
    daily_limit: access.daily_limit,
  };
}

export const PUBLIC_ENDPOINTS = ENDPOINTS.map((endpoint) => publicEndpoint(endpoint));

/** Endpoint list merged with the admin access configuration stored in Redis. */
export async function getPublicEndpoints(): Promise<PublicRestEndpoint[]> {
  const rules = await accessMap().catch(() => ({} as Record<string, EndpointAccessInfo>));
  return ENDPOINTS.map((endpoint) => publicEndpoint(endpoint, rules[endpoint.id]));
}

export function endpointById(id: string): EndpointDefinition | undefined {
  return ENDPOINTS.find((endpoint) => endpoint.id === id);
}

export function categoryCounts(endpoints: PublicRestEndpoint[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const endpoint of endpoints) counts[endpoint.category] = (counts[endpoint.category] ?? 0) + 1;
  return counts;
}

export { CATEGORIES };
