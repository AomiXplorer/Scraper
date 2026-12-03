import { PUBLIC_ENDPOINTS, CATEGORIES } from "@/lib/rest-api/public-catalog";
import { getActiveScrapers } from "@/lib/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const scrapers = await getActiveScrapers();
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://scraper.aznime.com";

  return Response.json(
    {
      success: true,
      data: {
        restApi: { basePath: "/api/v1", docs: `${base}/docs`, openapi: `${base}/api/openapi`, categories: CATEGORIES, endpoints: PUBLIC_ENDPOINTS },
        scrapers: scrapers.map((scraper) => ({
          name: scraper.meta.name,
          slug: scraper.slug,
          version: scraper.version,
          description: scraper.meta.description,
          basePath: `/${scraper.slug}/${scraper.version}`,
          docs: `${base}/docs/${scraper.slug}`,
          endpoints: scraper.endpoints.map((endpoint) => ({
            id: endpoint.id,
            title: endpoint.title,
            method: endpoint.method,
            path: `/${scraper.slug}/${scraper.version}${endpoint.path}`,
            params: endpoint.params ?? [],
            cacheSeconds: endpoint.cacheSeconds ?? 60,
          })),
        })),
      },
      meta: { generatedAt: new Date().toISOString() },
    },
    { headers: { "cache-control": "public, max-age=60, s-maxage=300" } }
  );
}
