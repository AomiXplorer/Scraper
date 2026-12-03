import type { MetadataRoute } from "next";
import { getActiveScrapers } from "@/lib/registry";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://scraper.aznime.com";
  const scrapers = await getActiveScrapers();

  const fixed = [
    "",
    "/docs",
    "/docs/authentication",
    "/docs/errors",
    "/docs/authoring",
    "/docs/integration/whatsapp",
    "/docs/integration/javascript",
    "/playground",
  ];

  return [
    ...fixed.map((path) => ({
      url: `${base}${path}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: path === "" ? 1 : 0.7,
    })),
    ...scrapers.map((scraper) => ({
      url: `${base}/docs/${scraper.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
