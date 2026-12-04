import type { MetadataRoute } from "next";

/** Only indexable public pages. Docs require a human session and must not be submitted as crawlable URLs. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://vierraapi.my.id").replace(/\/$/, "");
  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/scraper`, changeFrequency: "weekly", priority: 0.8 },
  ];
}
