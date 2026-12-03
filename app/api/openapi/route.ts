import { openApiDocument } from "@/lib/rest-api/openapi";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json(openApiDocument(process.env.NEXT_PUBLIC_SITE_URL ?? "https://scraper.aznime.com"), { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=60" } });
}
