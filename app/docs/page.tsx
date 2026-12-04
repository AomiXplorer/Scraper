import Link from "next/link";
import type { Metadata } from "next";
import { RestCatalog } from "@/components/rest-api/catalog";
import { CATEGORIES, PUBLIC_ENDPOINTS } from "@/lib/rest-api/public-catalog";
import "./rest-api.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "REST API Docs" };
export default async function DocsOverview({ searchParams }: { searchParams: Promise<{ category?: string; e?: string; q?: string }> }) {
  const { category, e, q } = await searchParams;
  const initialCategory = CATEGORIES.some(item => item.key === category) ? category : "all";
  return <article className="rest-docs"><header className="rest-docs__intro"><h1>API Docs</h1><p>Pilih kategori, buka fitur, lalu coba request langsung dari panel API.</p><div className="rest-docs__facts"><span><strong>{PUBLIC_ENDPOINTS.length}</strong> endpoint</span><span><strong>{CATEGORIES.length}</strong> kategori</span><code>/api/v1</code></div><div className="rest-docs__links"><a href="/api/openapi">OpenAPI JSON</a><Link href="/docs/scrapers">Dokumentasi scraper mandiri</Link></div></header><RestCatalog endpoints={PUBLIC_ENDPOINTS} categories={CATEGORIES} initialCategory={initialCategory} initialEndpointId={PUBLIC_ENDPOINTS.some(item => item.id === e) ? e : undefined} initialQuery={q?.slice(0, 200)} base={process.env.NEXT_PUBLIC_SITE_URL ?? "https://scraper.aznime.com"} /></article>;
}
