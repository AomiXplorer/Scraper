import "server-only";
import { CATEGORIES, ENDPOINTS } from "./catalog";
import type { EndpointDefinition, EndpointParam } from "./types";

export interface PublicRestEndpoint {
  id: string; name: string; description: string; category: string;
  path: string; params: EndpointParam[]; tags: string[]; configured: boolean;
}
export function publicEndpoint(endpoint: EndpointDefinition): PublicRestEndpoint {
  return { id: endpoint.id, name: endpoint.name, description: endpoint.description, category: endpoint.category, path: `/api/v1${endpoint.upstreamPath.replace(/^\/api/, "")}`, params: endpoint.params.map(param => ({ ...param, example: param.name === "email" ? "pengguna@example.com" : param.example })), tags: endpoint.tags, configured: !endpoint.sankaOnly || Boolean(process.env.SANKA_API_KEY) };
}
export const PUBLIC_ENDPOINTS = ENDPOINTS.map(publicEndpoint);
export { CATEGORIES };
