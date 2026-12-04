import type { Metadata } from "next";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { Playground } from "@/components/playground";
import { getActiveScrapers } from "@/lib/registry";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Scraper", alternates: { canonical: "/scraper" }, description: "Jelajahi scraper mandiri Vierra & Aomi, pilih sumber, dan coba endpoint untuk membangun integrasi datamu." };
export const revalidate = 0;

export default async function ScraperPage({
  searchParams,
}: {
  searchParams: Promise<{ scraper?: string; endpoint?: string }>;
}) {
  const [scrapers, query] = await Promise.all([getActiveScrapers(), searchParams]);

  const data = scrapers.map((scraper) => ({
    slug: scraper.slug,
    version: scraper.version,
    name: scraper.meta.name,
    endpoints: scraper.endpoints.map((endpoint) => ({
      id: endpoint.id,
      title: endpoint.title,
      description: endpoint.description,
      method: endpoint.method,
      path: endpoint.path,
      cacheSeconds: endpoint.cacheSeconds,
      params: endpoint.params ?? [],
    })),
  }));

  return (
    <>
      <SiteNav current="scraper" />
      <main id="main">
        <div className="container">
          <div className="play-head">
            <h1>Scraper</h1>
            <p className="lede">
              Ruang scraper mandiri Aomi. Pilih sumber, isi parameter, lalu coba data dari skrip yang terdaftar.
            </p>
          </div>
          <Playground
            scrapers={data}
            initialScraper={query.scraper}
            initialEndpoint={query.endpoint}
          />
        </div>
      </main>
      <SiteFooter scrapers={scrapers} />
    </>
  );
}
