import { CATEGORIES, PUBLIC_ENDPOINTS } from "@/lib/rest-api/public-catalog";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json({ success: true, author: "RendyZ", data: { basePath: "/api/v1", count: PUBLIC_ENDPOINTS.length, categories: CATEGORIES, endpoints: PUBLIC_ENDPOINTS }, message: "Daftar REST API Aomi" }, { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=60" } });
}
